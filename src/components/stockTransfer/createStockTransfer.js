const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const TransactionService = require('@/components/transaction/transaction.service');
const ServerError = require('@/utils/serverError');
// create stock transfer

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    to_store_id: Schema.uuid().required(),
    is_requested: Joi.boolean().default(false),
    products: Joi.when('is_requested', {
      is: true,
      then: Joi.array().items(Joi.object({
        id: Schema.uuid().required(),
        quantity: Joi.number().greater(0).required(),
        remark: Joi.string().max(1000).allow('', null),
      })).min(1).required(),
      otherwise: Joi.array().items(Joi.object({
        id: Schema.uuid().required(),
        price: Joi.number().min(0).required(),
        quantity: Joi.number().greater(0).required(),
        discount: Joi.number().min(0).max(100).default(0),
        remark: Joi.string().max(1000).allow('', null),
      })).min(1).required(),
    }),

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
  const { store_id } = req.params;
  const { to_store_id, is_requested, products, additional_charges, discount, cash_discount, tax, remark } = req.body;

  req.user.hasPermission(store_id, 'stockTransfer.create');

  const db = await Database.getConnection();

  try {

    let senderStoreId; let receiverStoreId;

    if (is_requested) {
      senderStoreId = to_store_id;
      receiverStoreId = store_id;
    } else {
      senderStoreId = store_id;
      receiverStoreId = to_store_id;
    }

    try {
      await db.queryOne('BEGIN');

      const stockTransfer = await db.namedQueryOne(`
      INSERT INTO stock_transfers
        (
          serial_number,
          sender_store_id, receiver_store_id, status, remark,
          created_by, updated_by, is_requested, requested_products
        )
      VALUES
        (
          (SELECT COALESCE(MAX(serial_number), 0) + 1 FROM stock_transfers),
          $sender_store_id, $receiver_store_id, $status, $remark,
          $created_by, $updated_by, $is_requested, $requested_products
        )
      RETURNING *
      `, { sender_store_id: senderStoreId, receiver_store_id: receiverStoreId, status: is_requested ? 'requested' : 'inventory_locked', remark, created_by: req.user.id, updated_by: req.user.id, is_requested, requested_products: is_requested ? products : [] });

      if (!is_requested) {

        const party = await db.queryOne(`
        SELECT * FROM parties WHERE store_id = $1 and type = 'store' and associated_store_id = $2
      `, [senderStoreId, receiverStoreId]);
        if (!party) throw new ServerError('NOT_FOUND', 'Party not found');

        const saleTransaction = await TransactionService.createTransaction(db, senderStoreId, {
          type: 'stock_send',
          date: new Date(),
          party_id: party.id,
          products,
          discount,
          cash_discount,
          tax,
          remark,
          additional_charges,
          stock_transfer_id: stockTransfer.id,
          created_by: req.user.id,
          updated_by: req.user.id,
        });

        await db.queryOne('UPDATE stock_transfers SET sale_transaction_id = $1 WHERE id = $2', [saleTransaction.id, stockTransfer.id]);
      }

      await db.queryOne('COMMIT');
      res.status(200).json(stockTransfer);

    } catch (error) {
      await db.queryOne('ROLLBACK');
      throw error;
    }

  } finally {
    db.release();
  }

};
