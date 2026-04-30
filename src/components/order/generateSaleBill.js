const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const OrderService = require('./order.service');

exports.validationSchema = {
  params: Joi.object({
    order_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { order_id } = req.params;

  const db = await Database.getConnection();

  try {
    const order = await db.queryOne('SELECT store_id FROM orders WHERE id = $1', [order_id]);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    req.user.permissionCheck(order.store_id, 'transaction.update');

    try {
      await db.query('BEGIN');

      const transactionId = await OrderService.generateSaleBill(db, order_id, req.user.id);

      await db.query('COMMIT');

      res.status(200).json({ message: 'Sale bill generated successfully', transaction_id: transactionId });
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
