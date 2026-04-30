const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const OrderService = require('./order.service');

exports.validationSchema = {
  params: Joi.object({
    order_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    status: Joi.string().valid('out_for_delivery', 'delivered', 'cancelled').required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { order_id } = req.params;
  const { status } = req.body;

  const db = await Database.getConnection();

  try {
    const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);
    if (!order) throw new ServerError('NOT_FOUND', 'Order not found');

    req.user.permissionCheck(order.store_id, 'transaction.update');

    try {
      await db.query('BEGIN');

      await OrderService.updateOrderStatus(db, order_id, status);

      await db.query('COMMIT');

      res.status(200).json({ message: `Order status updated to ${status}` });
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
