const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// List Transactions

exports.validationSchema = {

  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    offset: Joi.number().min(0).default(0),
    limit: Joi.number().min(1).max(100).default(10),
    type: Joi.string().valid('sale', 'purchase', 'sale_return', 'purchase_return'),
    party_id: Schema.uuid(),
    from: Joi.date().iso(),
    to: Joi.date().iso(),
    serial_number: Joi.number().min(1),
    search: Joi.string().max(200).allow('', null),
    sort_orders: Joi.array().items(Joi.object({
      field: Joi.string().valid('serial_number', 'total'),
      order: Joi.string().valid('asc', 'desc'),
    })).unique((a, b) => a.field === b.field).optional(),
  }),
};

/**
 *
 * @param {AppRequest} req
 */

exports.controller = async (req, res, next) => {
  const { offset = 0, limit = 30, type, party_id, from, to, serial_number, search, sort_orders } = req.customQuery;
  const { store_id } = req.params;
  req.user.permissionCheck(store_id, 'transaction.read');

  const db = await Database.getConnection();
  const parameter = Database.parameter();
  const pm = parameter;

  try {
    let where = '';
    let orderClause = 't.created_at DESC';

    if (type) where += ` AND t.type = ${pm.i(type)}`;

    if (party_id) where += ` AND t.party_id = ${pm.i(party_id)}`;

    if (from) where += ` AND t.created_at >= ${pm.i(from.toISOString())}`;

    if (to) {
      const endOfDay = new Date(to);
      endOfDay.setHours(23, 59, 59, 999);
      where += ` AND t.created_at <= ${pm.i(endOfDay.toISOString())}`;
    }


    if (serial_number) where += ` AND t.serial_number = ${pm.i(serial_number)}`;

    if (search) {
      const searchCondition = `
        (t.serial_number::text LIKE ${pm.i(`%${search}%`)} OR
        p.name::text LIKE ${pm.i(`%${search}%`)} OR
        t.remark::text LIKE ${pm.i(`%${search}%`)})
      `;
      where += ` AND (${searchCondition})`;
    }


    if (sort_orders && sort_orders.length > 0) {
      orderClause = sort_orders
        .map((order) => {
          if (order.field === 'serial_number') return `t.serial_number ${order.order}`;
          if (order.field === 'total') return `t.total ${order.order}`;
          return null;
        })
        .filter(Boolean)
        .join(', ');
    }

    const transactions = await db.queryAll(`
      SELECT
        t.id,
        t.serial_number,
        t.type,
        t.sub_total,
        t.discount,
        t.cash_discount,
        t.tax,
        t.total,
        t.remark,
        t.created_at,
        t.updated_at,
        COUNT(*) OVER() as pagination_total_count,

        json_build_object(
          'id', p.id,
          'name', p.name,
          'phone_number', p.phone_number
        ) as party,

        CASE WHEN t.created_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name,
            'phone_number', u.phone_number
          )
        END as created_by,

        CASE WHEN t.updated_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u2.id,
            'name', u2.name,
            'phone_number', u2.phone_number
          )
        END as updated_by

      FROM transactions t
      LEFT JOIN parties p ON t.party_id = p.id
      LEFT JOIN users u ON t.created_by = u.id
      LEFT JOIN users u2 ON t.updated_by = u2.id
      WHERE t.store_id = ${pm.i(store_id)} ${where}
      ORDER BY ${orderClause}
      OFFSET ${pm.i(offset)}
      LIMIT ${pm.i(limit)}
    `, pm.values);

    res.send(transactions);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
