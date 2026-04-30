const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const TransactionService = require('@/components/transaction/transaction.service');

// delete stock transfer

exports.validationSchema = {
  params: Joi.object({
    stock_transfer_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res) => {
  const { stock_transfer_id } = req.params;

  const db = await Database.getConnection();

  try {

    const existingStockTransfer = await db.queryOne(`
      SELECT * FROM stock_transfers WHERE id = $1
    `, [stock_transfer_id]);

    if (!existingStockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');

    req.user.permissionCheck(existingStockTransfer.sender_store_id, 'stockTransfer.delete');

    if (existingStockTransfer.status === 'completed') throw new ServerError('ERROR', 'Can not delete completed stock transfer');

    try {

      await db.query('BEGIN');

      await db.query(`
        UPDATE stock_transfers
        SET sale_transaction_id = NULL, purchase_transaction_id = NULL
        WHERE id = $1
      `, [stock_transfer_id]);

      if (existingStockTransfer.sale_transaction_id) await TransactionService.deleteTransaction(db, existingStockTransfer.sale_transaction_id);

      if (existingStockTransfer.purchase_transaction_id) await TransactionService.deleteTransaction(db, existingStockTransfer.purchase_transaction_id);

      await db.query(`
        DELETE FROM stock_transfers WHERE id = $1
      `, [stock_transfer_id]);

      await db.query('COMMIT');

      res.status(204).end();

    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }

  } finally {
    db.release();
  }
};
