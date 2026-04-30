const Database = require('./src/service/database');
const { updatePartyPendingAmount } = require('./src/components/party/creditCheck');

// CONFIGURATION
const STORE_ID = '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f';
const PARTY_ID = '94e7e0bb-9910-4beb-9b6c-9eb20d98f6a2';

async function seedBreach() {
    console.log(`Starting limit breach seed for party: ${PARTY_ID}`);
    const connection = await Database.getConnection();

    try {
        // 0. Clean up previous test data for this party
        console.log("Cleaning up previous data for party...");
        await connection.query('DELETE FROM account_transactions WHERE associated_party_id = $1', [PARTY_ID]);
        await connection.query('DELETE FROM transactions WHERE party_id = $1', [PARTY_ID]);

        // 1. Get Account ID for payments
        const account = await connection.queryOne(`SELECT id FROM accounts LIMIT 1`);
        if (!account) throw new Error('No accounts found for payment');
        const ACCOUNT_ID = account.id;

        // 2. Update Party Limits
        console.log("Updating party limits (Due Days: 50, Due Limit: 100,000)...");
        await connection.query(
            `UPDATE parties SET due_days = 50, due_limit = 100000 WHERE id = $1`,
            [PARTY_ID]
        );

        // 3. Calculate Date 52 Days Ago
        const today = new Date('2026-02-19'); // User specified today's date
        const overdueDate = new Date(today);
        overdueDate.setDate(today.getDate() - 52);
        const dateStr = overdueDate.toISOString();

        console.log(`Inserting transactions for date: ${dateStr} (52 days ago)`);

        // Generate random serials to avoid collisions
        const serial1 = Math.floor(Math.random() * 1000000) + 100000;
        const serial2 = serial1 + 1;
        const serial3 = serial1 + 2;
        const serial4 = serial1 + 3;

        // 3. Insert Transactions (Sales)
        // Sale 1: 80,000
        await connection.query(
            `INSERT INTO transactions (id, store_id, party_id, type, total, created_at, updated_at, serial_number, status, date) 
             VALUES (gen_random_uuid(), $1, $2, 'sale', 80000, $3, $3, $4, 'delivered', $3)`,
            [STORE_ID, PARTY_ID, dateStr, serial1]
        );

        // Sale 2: 80,000
        await connection.query(
            `INSERT INTO transactions (id, store_id, party_id, type, total, created_at, updated_at, serial_number, status, date) 
             VALUES (gen_random_uuid(), $1, $2, 'sale', 80000, $3, $3, $4, 'delivered', $3)`,
            [STORE_ID, PARTY_ID, dateStr, serial2]
        );

        // 4. Insert Payments (Account Transactions)
        // Part Payment 1: 20,000
        await connection.query(
            `INSERT INTO account_transactions (id, account_id, serial_number, type, category, amount, date, associated_party_id, created_at)
             VALUES (gen_random_uuid(), $1, $4, 'credit', 'party_payment', 20000, $2, $3, $2)`,
            [ACCOUNT_ID, dateStr, PARTY_ID, serial3]
        );

        // Part Payment 2: 10,000
        await connection.query(
            `INSERT INTO account_transactions (id, account_id, serial_number, type, category, amount, date, associated_party_id, created_at)
             VALUES (gen_random_uuid(), $1, $4, 'credit', 'party_payment', 10000, $2, $3, $2)`,
            [ACCOUNT_ID, dateStr, PARTY_ID, serial4]
        );

        // 5. Update Pending Amount
        console.log("Updating pending amount column...");
        await updatePartyPendingAmount(PARTY_ID);

        // 6. Verification Output
        const party = await connection.queryOne(`SELECT pending_amount, balance, due_limit, due_days FROM parties WHERE id = $1`, [PARTY_ID]);

        console.log("------------------------------------------------");
        console.log("SEED COMPLETE");
        console.log(`Pending Amount: ₹${party.pending_amount}`);
        console.log(`Due Limit:      ₹${party.due_limit}`);
        console.log(`Due Days:       ${party.due_days}`);

        const netAdded = 80000 + 80000 - 20000 - 10000;
        console.log(`Net Transaction Value Added: ₹${netAdded}`);

        if (Number(party.pending_amount) > Number(party.due_limit)) {
            console.log("RESULT: LIMIT BREACHED [SUCCESS]");
        } else {
            console.log("RESULT: Limit NOT breached (Check calculations)");
        }
        console.log("------------------------------------------------");

    } catch (error) {
        console.error('Seed failed:', error);
    } finally {
        connection.release();
    }
}

seedBreach();
