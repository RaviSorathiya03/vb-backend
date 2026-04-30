const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');
const TransactionService = require('@/components/transaction/transaction.service');
const { checkCreditStatus, updatePartyPendingAmount } = require('@/components/party/creditCheck');

// Create Transaction

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  body: Joi.object({

    type: Joi.string().valid('sale', 'purchase', 'sale_return', 'purchase_return', 'stock_send').required(),

    stock_transfer_id: Joi.when('type', {
      is: 'stock_send',
      then: Schema.uuid().required(),
      otherwise: Joi.valid(null).optional(),
    }),

    date: Joi.date().iso().required(),
    party_id: Schema.uuid().required(),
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
    cash_discount: Joi.number().default(0),
    tax: Joi.number().min(0).default(0),
    remark: Joi.string().max(1000).allow(''),
    status: Joi.string().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { type, date, party_id, products, discount, cash_discount, tax, remark, additional_charges, stock_transfer_id } = req.body;

  req.user.permissionCheck(store_id, 'transaction.create');

  const db = await Database.getConnection();

  try {

    // // Check Credit Limit for Sales
    // if (type === 'sale') {
    //   const creditStatus = await checkCreditStatus(party_id);
    //   if (creditStatus.isBlocked) {
    //     throw new ServerError('FORBIDDEN', creditStatus.reason);
    //   }
    // }

    if (type === 'stock_send') {
      if (!stock_transfer_id) throw new ServerError('ERROR', 'Stock transfer id is required');

      const stockTransfer = await db.queryOne(`
        SELECT * FROM stock_transfers WHERE id = $1
        `, [stock_transfer_id]);

      if (!stockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');
      req.user.permissionCheck(stockTransfer.sender_store_id, 'stockTransfer.update');
      if (stockTransfer.sender_store_id !== store_id) throw new ServerError('ERROR', 'You are not allowed to send stock to this store');
      if (stockTransfer.sale_transaction_id) throw new ServerError('ERROR', 'Stock transfer already has a sale transaction');
    }

    try {
      await db.query('BEGIN');

      const transaction = await TransactionService.createTransaction(db, store_id, {
        type,
        date,
        party_id,
        products,
        discount,
        cash_discount,
        tax,
        remark,
        additional_charges,
        stock_transfer_id,
        created_by: req.user.id,
        updated_by: req.user.id,
      });

      if (type === 'stock_send') {
        await db.queryOne(`
          UPDATE stock_transfers SET
            sale_transaction_id = $1,
            status = 'inventory_locked'
          WHERE id = $2
        `, [transaction.id, stock_transfer_id]);

      }

      await db.query('COMMIT');

      // Update pending amount for relevant transaction types
      if (['sale', 'sale_return', 'part_payment'].includes(type)) {
        // We don't await this to avoid blocking the response, or we can await if critical.
        // Given it's a critical financial figure, safely awaiting is better for consistency.
        await updatePartyPendingAmount(party_id).catch(err => console.error('Failed to update pending amount:', err));
      }

      res.status(200).json(transaction);

    } catch (error) {
      await db.namedQueryOne('ROLLBACK');
      throw error;
    }

  } finally {
    db.release();
  }
};
