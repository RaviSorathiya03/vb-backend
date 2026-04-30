const Database = require('../../service/database');

/**
 * Calculates the overdue amount for a party.
 * @param {string} partyId 
 * @param {number} dueDays 
 * @returns {Promise<number>}
 */
exports.calculatePendingAmount = async (partyId, dueDays) => {
    if (!dueDays || dueDays <= 0) return 0;

    const db = await Database.getConnection();
    try {
        const limitDateInterval = `${dueDays} days`;

        const result = await db.queryOne(`
            WITH sales_summary AS (
                SELECT 
                    COALESCE(SUM(total), 0) as overdue_sales
                FROM transactions 
                WHERE party_id = $1 
                  AND type = 'sale'
                  AND DATE(date) <= DATE(NOW() - INTERVAL '${limitDateInterval}')
            ),
            payments_summary AS (
                SELECT 
                    COALESCE(SUM(total), 0) as total_payments
                FROM transactions 
                WHERE party_id = $1 
                  AND type = 'sale_return'
            ),
            account_payments_summary AS (
                SELECT 
                    COALESCE(SUM(amount), 0) as total_account_payments
                FROM account_transactions 
                WHERE associated_party_id = $1 
                  AND category = 'party_payment'
                  AND type = 'credit'
            ),
            account_payments_debit AS (
                SELECT 
                    COALESCE(SUM(amount), 0) as total_account_payments_debits
                FROM account_transactions 
                WHERE associated_party_id = $1 
                  AND category = 'party_payment'
                  AND type = 'debit' AND DATE(date) <= DATE(NOW() - INTERVAL '${limitDateInterval}')
            )
          SELECT 
    s.overdue_sales,
    p.total_payments,
    ap.total_account_payments,
    ad.total_account_payments_debits,
    (SELECT COALESCE(opening_balance, 0) FROM parties WHERE id = $1) as opening_balance,
    (SELECT created_at FROM parties WHERE id = $1) as party_created_at
FROM sales_summary s, 
     payments_summary p, 
     account_payments_summary ap,
     account_payments_debit ad
        `, [partyId]);



        let overdueSales = Number(result.overdue_sales) + Number(result.total_account_payments_debits);
        let totalPayments = Number(result.total_payments) + Number(result.total_account_payments);
        const openingBalance = Number(result.opening_balance);

        totalPayments += openingBalance;
        return Math.max(0, overdueSales - totalPayments);
    } finally {
        db.release();
    }
};
/**
 * Calculates the pending (overdue) amount and checks credit limit status for a party.
 * logic:
 * 1. Limit Date = Current Date - due_days
 * 2. Overdue Sales = Sum of all 'sale' transactions created BEFORE Limit Date
 * 3. Total Payments = Sum of all 'part_payment' and 'sale_return' transactions (ever)
 * 4. Pending Amount (Overdue) = Overdue Sales - Total Payments
 *    - If > 0, party has overdue debt.
 * 
 * 5. Current Balance = Total Sales (All time) - Total Payments (All time)
 * 6. Credit Limit Status = Current Balance > due_limit
 * 
 * @param {string} partyId 
 * @returns {Promise<{
 *   isBlocked: boolean,
 *   reason: string | null,
 *   overdueAmount: number,
 *   currentBalance: number,
 *   dueLimit: number,
 *   dueDays: number
 * }>}
 */
exports.checkCreditStatus = async (partyId) => {
    const db = await Database.getConnection();

    try {
        // 1. Fetch Party Details
        const party = await db.queryOne(`
      SELECT id, name, due_limit, due_days FROM parties WHERE id = $1
    `, [partyId]);

        if (!party) {
            throw new Error('Party not found');
        }

        const dueLimit = Number(party.due_limit || 0);
        const dueDays = Number(party.due_days || 0);

        // If no limits are set, allow everything
        if (dueLimit === 0 && dueDays === 0) {
            return {
                isBlocked: false,
                reason: null,
                overdueAmount: 0,
                currentBalance: 0,
                dueLimit,
                dueDays
            };
        }

        // 2. Calculate Current Balance (Total Sales - Total Payments)
        const balanceResult = await db.queryOne(`
       SELECT 
          (SELECT COALESCE(SUM(total), 0) FROM transactions WHERE party_id = $1 AND type = 'sale') as total_sales,
          (SELECT COALESCE(SUM(total), 0) FROM transactions WHERE party_id = $1 AND type = 'sale_return') as total_returns,
          (SELECT COALESCE(SUM(amount), 0) FROM account_transactions WHERE associated_party_id = $1 AND category = 'party_payment' AND type = 'credit') as total_payments,
          (SELECT COALESCE(SUM(amount), 0) FROM account_transactions WHERE associated_party_id = $1 AND category = 'party_payment' AND type = 'debit') as total_account_debits,
          (SELECT COALESCE(opening_balance, 0) FROM parties WHERE id = $1) as opening_balance
    `, [partyId]);

        let totalSales = Number(balanceResult.total_sales) + Number(balanceResult.total_account_debits);
        let totalPayments = Number(balanceResult.total_returns) + Number(balanceResult.total_payments);
        const openingBalance = Number(balanceResult.opening_balance);

        // Include opening balance clearly in current balance calculation
        if (openingBalance < 0) {
            totalSales += Math.abs(openingBalance); // Debt
        } else if (openingBalance > 0) {
            totalPayments += openingBalance; // Payment
        }

        const currentBalance = totalSales - totalPayments;

        // Check 1: Credit Limit
        if (dueLimit > 0 && currentBalance > dueLimit) {
            return {
                isBlocked: true,
                reason: `Credit Limit Exceeded. Balance: ${currentBalance}, Limit: ${dueLimit}`,
                overdueAmount: 0, // We can calc if needed, but for now 0 is fine as reason is limit
                currentBalance,
                dueLimit,
                dueDays
            };
        }

        // Check 2: Overdue (Due Days)
        let overdueAmount = 0;
        if (dueDays > 0) {
            overdueAmount = await exports.calculatePendingAmount(partyId, dueDays);

            if (overdueAmount > 0) {
                return {
                    isBlocked: false, // Changed from true to false to allow transaction
                    reason: `Overdue Payment. Pending amount from before ${dueDays} days is ${overdueAmount}`,
                    overdueAmount,
                    currentBalance,
                    dueLimit,
                    dueDays
                };
            }
        }

        return {
            isBlocked: false,
            reason: null,
            overdueAmount,
            currentBalance,
            dueLimit,
            dueDays
        };

    } finally {
        db.release();
    }
};

/**
 * Updates the party's pending_amount column with the latest calculated value.
 * @param {string} partyId 
 */
exports.updatePartyPendingAmount = async (partyId) => {
    const db = await Database.getConnection();
    try {
        const party = await db.queryOne('SELECT due_days FROM parties WHERE id = $1', [partyId]);
        if (!party) return;

        const dueDays = Number(party.due_days || 0);
        const pendingAmount = await exports.calculatePendingAmount(partyId, dueDays);

        await db.query('UPDATE parties SET pending_amount = $1 WHERE id = $2', [pendingAmount, partyId]);
    } finally {
        db.release();
    }
};
