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

    await OrderService.rejectOrder(db, order_id);

    res.status(200).json({ message: 'Order rejected successfully' });
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
