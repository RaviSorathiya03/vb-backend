const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// List Products

exports.validationSchema = {
  query: Joi.object({
    offset: Schema.pagination.offset(),
    limit: Schema.pagination.limit(),
    search: Joi.string().max(255).allow('').default(''),
    category_id: Schema.uuid().allow(null),
    is_raw_product: Joi.boolean(),
    sort_orders: Joi.array().items(Joi.object({
      field: Joi.string().valid('name', 'price', 'code').required(),
      order: Joi.string().valid('asc', 'desc').required(),
    })).unique((a, b) => a.field === b.field).default([{ field: 'code', order: 'asc' }]),
    store_id: Schema.uuid().optional(),
    in_stock: Joi.boolean().optional(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { offset = 0, limit = 30, search = '', category_id, is_raw_product, sort_orders, store_id, in_stock } = req.customQuery;
  const pm = Database.parameter();

  let whereClause = ' TRUE ';
  const orderBy = '';

  if (is_raw_product !== undefined) whereClause += ` AND p.is_raw_product = ${pm.i(is_raw_product)} `;

  if (category_id) whereClause += ` AND p.category_id = ${pm.i(category_id)} `;

  if (search) whereClause += ` AND (p.name ILIKE '%' || ${pm.i(search)} || '%' OR p.code ILIKE '%' || ${pm.i(search)} || '%') `;

  // Build inventories join to preserve products without any inventory rows
  let inventoriesJoin = 'LEFT JOIN inventories i ON p.id = i.product_id';
  if (store_id) {
    inventoriesJoin += ` AND i.store_id = ${pm.i(store_id)} `;
  }

  let stockFilterClause = '';
  if (in_stock !== undefined) {
    if (in_stock) {
      stockFilterClause = 'AND total_stock >=0';
    } else {
      stockFilterClause = 'AND total_stock <= 0';
    }
  }

  // if (sort_orders && sort_orders.length > 0) {
  //   orderBy = sort_orders
  //     .map((order) => {
  //       if (order.field === 'name') return `pwts.name ${order.order}`;
  //       if (order.field === 'price') return `pwts.price ${order.order}`;
  //       if (order.field === 'code') return `pwts.code ${order.order}`;
  //       return null;
  //     })
  //     .filter(Boolean)
  //     .join(', ');
  // }

  const products = await db.queryAll(`
    with products_with_total_stock as (
      SELECT
        p.*,
        json_build_object(
          'id', pc.id,
          'name', pc.name
        ) AS category,
        COALESCE(SUM(i.stock), 0) AS total_stock,
        COALESCE(SUM(i.booked), 0) AS total_booked
      FROM products p
      LEFT JOIN product_categories pc ON p.category_id = pc.id
      ${inventoriesJoin}
      WHERE ${whereClause}
      GROUP BY p.id, p.name, pc.id, pc.name
    ),

    products_with_images as (
      SELECT
        p.*,
        COALESCE(array_agg(json_build_object(
          'id', pi.id,
          'image', pi.image
        ) ORDER BY pi.id) FILTER (WHERE pi.id IS NOT NULL), '{}') AS images
      FROM products p
      LEFT JOIN product_images pi ON p.id = pi.product_id
      WHERE p.id IN (SELECT id FROM products_with_total_stock)
      GROUP BY p.id
    )

    SELECT
      pwts.*,
      pwi.images
    FROM products_with_total_stock pwts
    LEFT JOIN products_with_images pwi ON pwts.id = pwi.id
    WHERE pwi.images IS NOT NULL ${stockFilterClause}
    ORDER BY CAST(COALESCE(SUBSTRING(pwts.code FROM '([0-9]+)$'), '0') AS INTEGER) DESC
    OFFSET ${pm.i(offset)} LIMIT ${pm.i(limit)}
      `, pm.values);

  res.status(200).json(products);

};
