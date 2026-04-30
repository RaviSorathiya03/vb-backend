const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const TransactionService = require('@/components/transaction/transaction.service');
// update stock transfer

exports.validationSchema = {
  params: Joi.object({
    stock_transfer_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    products: Joi.array().items(Joi.object({
      id: Schema.uuid().required(),
      price: Joi.number().min(0).required(),
      quantity: Joi.number().greater(0).required(),
      discount: Joi.number().min(0).max(100).default(0),
      remark: Joi.string().max(1000).allow(''),
    })).min(1).required(),

    additional_charges: Joi.array().items(Joi.object({
      name: Joi.string().required(),
      amount: Joi.number().min(0).required(),
    })).max(5).default([]),
    discount: Joi.number().min(0).max(100).default(0),
    cash_discount: Joi.number().min(0).default(0),
    tax: Joi.number().min(0).default(0),
    remark: Joi.string().max(1000).allow(''),
  }),
};

exports.controller = async (req, res) => {
  const { stock_transfer_id } = req.params;
  const { products, additional_charges, discount, cash_discount, tax, remark } = req.body;

  const db = await Database.getConnection();

  try {

    await db.query('BEGIN');

    const existingStockTransfer = await db.queryOne(`
      SELECT * FROM stock_transfers WHERE id = $1
    `, [stock_transfer_id]);

    if (!existingStockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');
    if (existingStockTransfer.status === 'completed' || existingStockTransfer.purchase_transaction_id) throw new ServerError('ERROR', 'Can not update completed stock transfer');

    req.user.permissionCheck(existingStockTransfer.sender_store_id, 'stockTransfer.update');

    if (!existingStockTransfer.sale_transaction_id) {

      const party = await db.queryOne(`
        SELECT id FROM parties WHERE store_id = $1 and type = 'store' and associated_store_id = $2
      `, [existingStockTransfer.sender_store_id, existingStockTransfer.receiver_store_id]);

      if (!party) throw new ServerError('ERROR', 'Party not found');

      const newTransaction = await TransactionService.createTransaction(
        db,
        existingStockTransfer.sender_store_id,
        {
          type: 'stock_send',
          date: new Date(),
          party_id: party.id,
          products,
          discount,
          cash_discount,
          tax,
          additional_charges,
          stock_transfer_id,
          remark,
          created_by: req.user.id,
          updated_by: req.user.id,
        },
      );

      await db.queryOne(`
        UPDATE stock_transfers SET sale_transaction_id = $1 WHERE id = $2
      `, [newTransaction.id, stock_transfer_id]);
    } else {

      await TransactionService.updateTransaction(
        db,
        existingStockTransfer.sale_transaction_id,
        {
          products,
          discount,
          cash_discount,
          tax,
          additional_charges,
          remark,
          updated_by: req.user.id,
        },
      );
    }

    await db.queryOne(`
      UPDATE stock_transfers SET status = 'inventory_locked' WHERE id = $1
    `, [stock_transfer_id]);

    await db.query('COMMIT');

    res.status(204).end();
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }

};
