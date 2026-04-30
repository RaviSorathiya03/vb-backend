const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const OrderService = require('./order.service');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    offset: Joi.number().min(0).default(0),
    limit: Joi.number().min(1).max(100).default(10),
    party_id: Schema.uuid(),
    from: Joi.date().iso(),
    to: Joi.date().iso(),
    serial_number: Joi.alternatives().try(Joi.number().min(1), Joi.string().max(100)),
    search: Joi.string().max(200).allow('', null),
    status: Joi.string(),
    sort_orders: Joi.array().items(Joi.object({
      field: Joi.string().valid('serial_number', 'total'),
      order: Joi.string().valid('asc', 'desc'),
    })).unique((a, b) => a.field === b.field).optional(),
    sale_bill: Joi.boolean().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const {
    offset = 0,
    limit = 30,
    party_id,
    from,
    to,
    serial_number,
    search,
    sort_orders,
    status,
    sale_bill,
  } = req.customQuery;

  const { store_id } = req.params;
  req.user.permissionCheck(store_id, 'transaction.read');

  const db = await Database.getConnection();
  const pm = Database.parameter();

  try {
    const orderColumnsList = await db.queryAll(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'orders'
    `);

    const orderColumns = new Set(orderColumnsList.map((row) => row.column_name));

    const hasColumn = (column) => orderColumns.has(column);

    const hasPartyId = hasColumn('party_id');
    const hasStatus = hasColumn('status');
    const hasSaleBill = hasColumn('sale_bill');
    const hasRemark = hasColumn('remark');
    const hasOrderNumber = hasColumn('order_number');
    const hasDate = hasColumn('date');
    const hasSubtotal = hasColumn('subtotal');
    const hasDiscount = hasColumn('discount');
    const hasCashDiscount = hasColumn('cash_discount');
    const hasTax = hasColumn('tax');
    const hasTotalAmount = hasColumn('total_amount');
    const hasFrom = hasColumn('from');

    const orderNumberExpr = hasOrderNumber ? 'o.order_number' : 'o.id::text';
    const dateExpr = hasDate ? 'o.date' : 'o.created_at';
    const statusExpr = hasStatus
      ? "CASE WHEN o.status = 'processing' THEN 'pending' ELSE o.status END"
      : "'pending'::text";

    const subTotalExpr = hasSubtotal ? 'o.subtotal' : '0::numeric';
    const discountExpr = hasDiscount ? 'o.discount' : '0::numeric';
    const cashDiscountExpr = hasCashDiscount ? 'o.cash_discount' : '0::numeric';
    const taxExpr = hasTax ? 'o.tax' : '0::numeric';
    const totalExpr = hasTotalAmount ? 'o.total_amount' : '0::numeric';
    const remarkExpr = hasRemark ? 'o.remark' : "''::text";
    const saleBillExpr = hasSaleBill ? 'o.sale_bill' : 'false';
    const fromExpr = hasFrom ? 'o."from"' : "'web'::text";
    const partyIdExpr = hasPartyId ? 'o.party_id' : 'NULL::uuid';

    let where = '';
    let orderClause = 'o.created_at DESC';

    if (party_id) {
      if (hasPartyId) where += ` AND o.party_id = ${pm.i(party_id)}`;
      else where += ' AND 1 = 0';
    }

    if (from) where += ` AND ${dateExpr} >= ${pm.i(from.toISOString())}`;
    if (to) where += ` AND ${dateExpr} <= ${pm.i(to.toISOString())}`;

    if (status && hasStatus) {
      if (status.includes(',')) {
        const statuses = status
          .split(',')
          .map((s) => OrderService.normalizeStatusForStorage(s.trim()));

        where += ` AND o.status IN (${statuses.map((s) => pm.i(s)).join(', ')})`;
      } else {
        where += ` AND o.status = ${pm.i(OrderService.normalizeStatusForStorage(status.trim()))}`;
      }
    }

    if (serial_number !== undefined && serial_number !== null && serial_number !== '') {
      where += ` AND ${orderNumberExpr}::text LIKE ${pm.i(`%${serial_number}%`)}`;
    }

    if (search) {
      const searchConditions = [
        `${orderNumberExpr}::text LIKE ${pm.i(`%${search}%`)}`,
        `p.name::text LIKE ${pm.i(`%${search}%`)}`,
      ];

      if (hasRemark) {
        searchConditions.push(`o.remark::text LIKE ${pm.i(`%${search}%`)}`);
      }

      where += ` AND (${searchConditions.join(' OR ')})`;
    }

    if (sale_bill !== undefined) {
      if (hasSaleBill) where += ` AND o.sale_bill = ${pm.i(sale_bill)}`;
      else if (sale_bill) where += ' AND 1 = 0';
    }

    if (sort_orders && sort_orders.length > 0) {
      const resolvedOrder = sort_orders
        .map((order) => {
          if (order.field === 'serial_number') return `${orderNumberExpr} ${order.order}`;
          if (order.field === 'total') return hasTotalAmount ? `o.total_amount ${order.order}` : null;
          return null;
        })
        .filter(Boolean)
        .join(', ');

      if (resolvedOrder) orderClause = resolvedOrder;
    }

    const partyJoin = hasPartyId
      ? 'LEFT JOIN parties p ON o.party_id = p.id'
      : 'LEFT JOIN parties p ON false';

    const orders = await db.queryAll(`
      SELECT
        o.id,
        ${orderNumberExpr} AS serial_number,
        'sale'::text AS type,
        ${subTotalExpr} AS sub_total,
        ${discountExpr} AS discount,
        ${cashDiscountExpr} AS cash_discount,
        ${taxExpr} AS tax,
        ${totalExpr} AS total,
        ${remarkExpr} AS remark,
        ${statusExpr} AS status,
        ${dateExpr} AS date,
        o.created_at,
        o.updated_at,
        ${saleBillExpr} AS sale_bill,
        ${fromExpr} AS "from",
        ${partyIdExpr} AS party_id,
        COUNT(*) OVER() AS pagination_total_count,

        CASE WHEN p.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', p.id,
            'name', p.name,
            'phone_number', p.phone_number
          )
        END AS party,

        NULL::json AS created_by,
        NULL::json AS updated_by

      FROM orders o
      ${partyJoin}
      WHERE o.store_id = ${pm.i(store_id)} ${where}
      ORDER BY ${orderClause}
      OFFSET ${pm.i(offset)}
      LIMIT ${pm.i(limit)}
    `, pm.values);

    res.send(orders);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
