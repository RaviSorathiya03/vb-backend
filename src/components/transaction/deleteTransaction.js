const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');
const TransactionService = require('./transaction.service');

// delete Transaction

exports.validationSchema = {
  params: Joi.object({
    transaction_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { transaction_id } = req.params;

  const db = await Database.getConnection();

  try {

    const existingTransaction = await db.queryOne('SELECT id, type, store_id FROM transactions WHERE id = $1', [transaction_id]);
    if (!existingTransaction) throw new ServerError('NOT_FOUND', 'Transaction not found');

    if (existingTransaction.type === 'stock_send' || existingTransaction.type === 'stock_receive') throw new ServerError('ERROR', 'Stock send and receive transactions cannot be deleted');

    req.user.permissionCheck(existingTransaction.store_id, 'transaction.delete');

    try {
      await db.query('BEGIN');

      await TransactionService.deleteTransaction(db, transaction_id);

      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }

    res.status(204).send();
  } finally {
    db.release();
  }
};
