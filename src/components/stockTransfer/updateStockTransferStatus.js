const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const TransactionService = require('@/components/transaction/transaction.service');

// update stock transfer status

exports.validationSchema = {
  params: Joi.object({
    stock_transfer_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    status: Joi.string().valid('pending', 'accepted', 'rejected', 'completed', 'cancelled', 'out_for_delivery', 'inventory_locked').required(),
    message: Joi.string().optional(),
  }),
};

exports.controller = async (req, res) => {
  const { stock_transfer_id } = req.params;
  const { status, message } = req.body;

  const db = await Database.getConnection();

  const stockTransfer = await db.queryOne(`
    SELECT * FROM stock_transfers WHERE id = $1
  `, [stock_transfer_id]);

  if (!stockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');
  if (stockTransfer.status === 'completed' || stockTransfer.purchase_transaction_id) throw new ServerError('ERROR', 'Can not update completed stock transfer');

  try {

    if (status === 'rejected') {
      req.user.permissionCheck(stockTransfer.receiver_store_id, 'stockTransfer.update');
      await db.query('UPDATE stock_transfers SET status = $1, meta = $2 WHERE id = $3', [status, { message }, stock_transfer_id]);

      return res.status(204).end();
    } if (status === 'completed') {
      req.user.permissionCheck(stockTransfer.receiver_store_id, 'stockTransfer.update');

      if (!stockTransfer.sale_transaction_id) throw new ServerError('ERROR', 'Sale transaction not found');

      try {

        await db.query('BEGIN');

        const saleTransaction = await db.queryOne('SELECT * FROM transactions WHERE id = $1', [stockTransfer.sale_transaction_id]);
        const products = await db.queryAll('SELECT product_id as id, price, quantity, discount, remark FROM transaction_items WHERE transaction_id = $1', [stockTransfer.sale_transaction_id]);

        const party = await db.queryOne(`
          SELECT id FROM parties WHERE type = 'store' AND store_id = $1 AND associated_store_id = $2
          `, [stockTransfer.receiver_store_id, stockTransfer.sender_store_id]);

        if (!party) throw new ServerError('NOT_FOUND', 'Party store not found');

        const receiveTransaction = await TransactionService.createTransaction(db, stockTransfer.receiver_store_id, {
          type: 'stock_receive',
          date: new Date(),
          party_id: party.id,
          products,
          discount: saleTransaction.discount,
          cash_discount: saleTransaction.cash_discount,
          tax: saleTransaction.tax,
          remark: saleTransaction.remark,
          additional_charges: saleTransaction.additional_charges,
          stock_transfer_id,
          created_by: req.user.id,
          updated_by: req.user.id,
        });

        await db.query(`
          UPDATE stock_transfers
          SET
            status = $1,
            meta = $2,
            purchase_transaction_id = $3
          WHERE id = $4
          `, [status, { message }, receiveTransaction.id, stock_transfer_id]);

        await db.query('COMMIT');
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      }

      return res.status(204).end();
    }

    req.user.permissionCheck(stockTransfer.sender_store_id, 'stockTransfer.update');

    await db.query('UPDATE stock_transfers SET status = $1, meta = $2 WHERE id = $3', [status, { message }, stock_transfer_id]);

    return res.status(204).end();

  } finally {
    db.release();
  }

};
