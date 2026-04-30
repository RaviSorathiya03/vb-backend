const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const { updatePartyPendingAmount } = require('@/components/party/creditCheck');

// create store account transaction

exports.validationSchema = {
  params: Joi.object({
    account_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    type: Joi.string().valid('debit', 'credit').required(),
    date: Joi.date().iso().required(),
    category: Joi.string().valid('party_payment', 'expense', 'other', 'employee_payment', 'sale', 'sale_return').required(),
    amount: Joi.number().greater(0).required(),
    description: Joi.string().max(255).allow('').optional(),

    associated_party_id: Joi.when('category', {
      is: 'party_payment',
      then: Schema.uuid().required(),
      otherwise: Schema.uuid().required().optional(),
    }),

    associated_employee_id: Joi.when('category', {
      is: 'employee_payment',
      then: Schema.uuid().required(),
      otherwise: Schema.uuid().required().optional(),
    }),
  }),
};

exports.controller = async (req, res, next) => {
  const { account_id } = req.params;
  const { type, date, category, amount, description, associated_party_id, associated_employee_id } = req.body;
  console.log(typeof date);
  const db = await Database.getConnection();

  try {

    const account = await db.queryOne('SELECT store_id FROM accounts WHERE id = $1', [account_id]);
    if (!account) throw new ServerError('NOT_FOUND', 'Account not found');
    req.user.permissionCheck(account.store_id, 'store.account');

    try {
      await db.query('BEGIN ');

      const transaction = await db.queryOne(`
          INSERT INTO account_transactions
          (
            serial_number,
            account_id, type, date, category, amount, description,
            associated_party_id, associated_employee_id, created_by
          )
          VALUES (
            (
              SELECT COALESCE(MAX(serial_number), 0) + 1 FROM account_transactions),
              $1, $2, $3, $4, $5, $6,
              $7, $8, $9
            )
          RETURNING *
        `, [account_id, type, date.toISOString(), category, amount, description, associated_party_id, associated_employee_id, req.user.id]);

      const balanceToUpdate = type === 'credit' ? amount : -amount;

      await db.queryOne(`
        UPDATE accounts
        SET balance = balance + $1
        WHERE id = $2
      `, [balanceToUpdate, account_id]);

      if (category === 'party_payment') {
        await db.query(`
          UPDATE parties
          SET balance = balance + $1
          WHERE id = $2
        `, [balanceToUpdate, associated_party_id]);
      }

      if (category === 'employee_payment') {
        await db.query(`
          UPDATE employees
          SET balance = balance + $1
          WHERE id = $2
        `, [balanceToUpdate, associated_employee_id]);
      }

      await db.query('COMMIT');

      // Update pending amount for party payments
      if (['party_payment', 'sale', 'sale_return'].includes(category) && associated_party_id) {
        await updatePartyPendingAmount(associated_party_id).catch(err => console.error('Failed to update pending amount:', err));
      }

      res.status(200).json(transaction);
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }

  } finally {
    db.release();
  }
};
