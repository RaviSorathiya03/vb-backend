const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list inventories

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    category_id: Schema.uuid().optional(),
    limit: Schema.pagination.limit(),
    low_stock: Joi.boolean().optional(),
    out_of_stock: Joi.boolean().optional(),
    in_stock: Joi.boolean().optional(),
    offset: Schema.pagination.offset(),
    search: Joi.string().max(200).allow('').default(''),
    sort_orders: Joi.array().items(Joi.object({
      field: Joi.string().valid('name', 'stock', 'price', 'min_stock', 'code').required(),
      order: Joi.string().valid('asc', 'desc').required(),
    })).unique((a, b) => a.field === b.field).default([{ field: 'code', order: 'asc' }]),
    is_raw_product: Joi.boolean(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { category_id, limit, offset, search, sort_orders, low_stock, out_of_stock, in_stock, is_raw_product } = req.customQuery;

  const db = await Database.getConnection();

  try {

    req.user.permissionCheck(store_id, 'inventory.read');

    const pm = Database.parameter();

    let where = ' TRUE ';
    let orderBy = '';

    if (category_id) where += ` AND pc.id = ${pm.i(category_id)} `;
    if (search) where += ` AND (p.name ILIKE ${pm.i(`%${search}%`)} OR p.code ILIKE ${pm.i(`%${search}%`)}) `;
    if (low_stock) where += ' AND i.stock < i.min_stock ';
    if (out_of_stock) where += ' AND i.stock = 0 ';
    if (in_stock) where += ' AND i.stock > 0 ';

    if (is_raw_product !== undefined) where += ` AND p.is_raw_product = ${pm.i(is_raw_product)} `;

    if (sort_orders && sort_orders.length > 0) {
      orderBy = sort_orders
        .map((order) => {
          if (order.field === 'name') return `p.name ${order.order}`;
          if (order.field === 'stock') return `i.stock ${order.order}`;
          if (order.field === 'price') return `p.price ${order.order}`;
          if (order.field === 'min_stock') return `i.min_stock ${order.order}`;
          if (order.field === 'code') return `p.code ${order.order}`;
          return null;
        })
        .filter(Boolean)
        .join(', ');
    }

    const inventories = await db.queryAll(`
      SELECT
        p.*,
        COALESCE(i.stock, 0) as stock,
        COALESCE(i.booked, 0) as booked,
        i.min_stock,
        i.location,
        COALESCE(i.max_quantity, 0) as max_quantity,
        COALESCE(inv.total_stock, 0) as total_stock,
        COALESCE(inv.total_booked, 0) as total_booked,
        COALESCE(inv.total_max_quantity, 0) as total_max_quantity,
        json_build_object(
          'id', pc.id,
          'name', pc.name
        ) as category
      FROM products p
      LEFT JOIN product_categories pc ON pc.id = p.category_id
      LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = ${pm.i(store_id)}
      LEFT JOIN (
        SELECT product_id, SUM(stock) as total_stock, SUM(booked) as total_booked, SUM(COALESCE(max_quantity, 0)) as total_max_quantity
        FROM inventories
        GROUP BY product_id
      ) inv ON inv.product_id = p.id
      WHERE ${where}
      ORDER BY ${orderBy}
      LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
    `, pm.values);

    res.status(200).json(inventories);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
