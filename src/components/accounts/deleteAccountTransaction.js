const Joi = require('joi');

const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const { updatePartyPendingAmount } = require('@/components/party/creditCheck');

exports.validationSchema = {
  params: Joi.object({
    account_transaction_id: Schema.uuid().required(),
  }),
};

async function updatePartyBalanceWithAmount(db, partyId, amountToUpdate) {
  await db.query(`--sql
      UPDATE parties SET
        balance = balance + $1
      WHERE id = $2
    `, [amountToUpdate, partyId]);
}

async function updateEmployeeBalanceWithAmount(db, employeeId, amountToUpdate) {
  await db.query(`--sql
      UPDATE employees SET
        balance = balance + $1
      WHERE id = $2
    `, [amountToUpdate, employeeId]);
}

async function updateAccountBalance(db, accountId, amountToUpdate) {
  await db.query(`--sql
    UPDATE accounts SET
      balance = balance + $1
    WHERE id = $2
  `, [amountToUpdate, accountId]);
}

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { account_transaction_id } = req.params;

  const existingTransaction = await db.queryOne(`
    SELECT
      at.*,
      a.store_id as store_id
    FROM account_transactions at
    LEFT JOIN accounts a ON at.account_id = a.id
    WHERE at.id = $1
  `, [account_transaction_id]);

  if (!existingTransaction) throw new ServerError('NOT_FOUND', 'account transaction not found');

  try {
    await db.query('BEGIN');

    const amountToUpdate = existingTransaction.type === 'credit' ? -existingTransaction.amount : existingTransaction.amount;

    if (existingTransaction.category === 'party_payment') await updatePartyBalanceWithAmount(db, existingTransaction.associated_party_id, amountToUpdate);
    if (existingTransaction.category === 'employee_payment') await updateEmployeeBalanceWithAmount(db, existingTransaction.associated_employee_id, amountToUpdate);
    await updateAccountBalance(db, existingTransaction.account_id, amountToUpdate);

    await db.query('DELETE FROM account_transactions WHERE id = $1', [account_transaction_id]);

    await db.query('COMMIT');

    // Update pending amount for party payments
    if (['party_payment', 'sale', 'sale_return'].includes(existingTransaction.category) && existingTransaction.associated_party_id) {
      await updatePartyPendingAmount(existingTransaction.associated_party_id).catch(err => console.error('Failed to update pending amount:', err));
    }

    res.status(204).end();

  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};
