const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');
const OrderService = require('./order.service');

exports.validationSchema = {
  params: Joi.object({
    order_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    party_id: Schema.uuid().required(),
    date: Joi.date().iso().required(),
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
    status: Joi.string().valid('accept', 'reject', 'pending', 'processing', 'out_for_delivery', 'delivered', 'cancelled').optional(),
    type: Joi.string().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { order_id } = req.params;
  const {
    party_id,
    date,
    products,
    discount,
    cash_discount,
    tax,
    remark,
    additional_charges,
    status,
  } = req.body;

  const db = await Database.getConnection();

  try {
    const existingOrder = await db.queryOne('SELECT id, store_id, status, sale_bill FROM orders WHERE id = $1', [order_id]);
    if (!existingOrder) throw new ServerError('NOT_FOUND', 'Order not found');

    req.user.permissionCheck(existingOrder.store_id, 'transaction.update');

    const currentStatus = OrderService.normalizeStatusForStorage(existingOrder.status);
    const requestedStatus = OrderService.normalizeStatusForStorage(status || currentStatus);

    if (currentStatus === 'delivered') throw new ServerError('ERROR', 'You cannot update a delivered order');
    if (currentStatus === 'cancelled') throw new ServerError('ERROR', 'You cannot update a cancelled order');
    if (currentStatus === 'accept' && requestedStatus === 'reject') throw new ServerError('ERROR', 'You cannot reject an accepted order');
    if (currentStatus === 'reject' && requestedStatus === 'accept') throw new ServerError('ERROR', 'You cannot accept a rejected order');

    try {
      await db.query('BEGIN');

      await OrderService.updateOrder(
        db,
        order_id,
        {
          date,
          party_id,
          products,
          discount,
          cash_discount,
          tax,
          remark,
          additional_charges,
          status: requestedStatus,
          updated_by: req.user.id,
        },
      );

      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }

    res.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
