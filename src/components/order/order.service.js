const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

const STOCK_DEDUCT_STATUSES = ['accept', 'out_for_delivery', 'delivered'];
const BOOKED_STATUSES = ['accept', 'out_for_delivery'];
const PENDING_STATUSES = ['processing', 'pending'];

function normalizeStatusForStorage(status) {
  if (!status) return status;
  const s = String(status).trim().toLowerCase();
  if (s === 'pending') return 'processing';
  if (s === 'out for delivery') return 'out_for_delivery';
  return s;
}

function normalizeStatusForResponse(status) {
  if (!status) return status;
  return status === 'processing' ? 'pending' : status;
}

function isPendingStatus(status) {
  return PENDING_STATUSES.includes(normalizeStatusForStorage(status));
}

function inventoryCheck(dbProducts, products) {
  dbProducts.forEach((dbProduct) => {
    const sameItems = products.filter((p) => p.id === dbProduct.id);
    if (sameItems.length === 0) throw new ServerError('NOT_FOUND', 'Product not found');

    const totalQuantity = sameItems.reduce((acc, item) => acc + item.quantity, 0);
    if (totalQuantity > dbProduct.stock) {
      throw new ServerError('ERROR', `Product '${dbProduct.name}' out of stock. you requested total ${totalQuantity} but only ${dbProduct.stock} is available`, {
        message: `Product '${dbProduct.name}' out of stock. you requested total ${totalQuantity} but only ${dbProduct.stock} is available`,
        product: {
          id: dbProduct.id,
          name: dbProduct.name,
          stock: dbProduct.stock,
          requested_quantity: totalQuantity,
        },
      });
    }
  });
}

function sanitizeProducts(products = []) {
  return products.map((product) => ({
    id: product.id,
    price: Number(product.price) || 0,
    quantity: Number(product.quantity) || 0,
    discount: Number(product.discount) || 0,
    remark: product.remark || '',
  }));
}

function sanitizeAdditionalCharges(additional_charges = []) {
  if (!Array.isArray(additional_charges)) return [];
  return additional_charges.map((charge) => ({
    name: charge?.name || '',
    amount: Number(charge?.amount) || 0,
  }));
}

function calculateOrderItems(products) {
  return products.map((product) => {
    const lineTotal = (product.price - ((product.price * product.discount) / 100)) * product.quantity;
    return {
      product_id: product.id,
      price: product.price,
      quantity: product.quantity,
      discount: product.discount,
      total: lineTotal,
      remark: product.remark,
    };
  });
}

function calculateOrderTotals(transactionItems, discount, cash_discount, tax, additional_charges) {
  const subTotal = transactionItems.reduce((acc, item) => acc + item.total, 0);

  let total = subTotal - (subTotal * (discount / 100)) - cash_discount;
  total += ((total * tax) / 100);
  total += additional_charges.reduce((acc, item) => acc + item.amount, 0);

  return { subTotal, total };
}

async function insertOrderItems(db, order_id, orderItems) {
  const pm = Database.parameter();

  const orderItemsValues = orderItems.map((item) => `(
      ${pm.i(order_id)},
      ${pm.i(item.product_id)},
      ${pm.i(item.price)}::numeric,
      ${pm.i(item.quantity)}::numeric,
      ${pm.i(item.discount)}::numeric,
      ${pm.i(item.total)}::numeric,
      ${pm.i(item.remark)}
    )`);

  await db.queryAll(`
      INSERT INTO order_items (order_id, product_id, price, quantity, discount, total, remark)
      VALUES ${orderItemsValues.join(',')}
    `, pm.values);
}

async function addPartyBalance(db, party_id, amount) {
  await db.query('UPDATE parties SET balance = balance + $1 WHERE id = $2', [amount, party_id]);
}

async function inventoryInForOrder(db, order_id) {
  await db.query(`
      WITH aggregated_items AS (
        SELECT product_id, SUM(quantity) as total_quantity
        FROM order_items
        WHERE order_id = $1
        GROUP BY product_id
      )
      INSERT INTO inventories (store_id, product_id, stock)
      SELECT o.store_id, ai.product_id, ai.total_quantity
      FROM aggregated_items ai
      JOIN orders o ON o.id = $1
      ON CONFLICT (store_id, product_id) DO UPDATE
      SET stock = inventories.stock + EXCLUDED.stock
    `, [order_id]);
}

async function inventoryOutForOrder(db, order_id) {
  await db.query(`
    INSERT INTO inventories (store_id, product_id, stock)
    SELECT o.store_id, oi.product_id, 0 as stock
    FROM order_items oi
    LEFT JOIN orders o ON o.id = oi.order_id
    WHERE o.id = $1
    ON CONFLICT (store_id, product_id) DO NOTHING
  `, [order_id]);

  await db.query(`
    WITH aggregated_items AS (
      SELECT product_id, SUM(quantity) as total_quantity
      FROM order_items
      WHERE order_id = $1
      GROUP BY product_id
    )
    UPDATE inventories i
    SET stock = i.stock - ai.total_quantity
    FROM aggregated_items ai
    JOIN orders o ON o.id = $1
    WHERE
      i.store_id = o.store_id AND
      i.product_id = ai.product_id
  `, [order_id]);
}

async function inventoryBookForOrder(db, order_id) {
  await db.query(`
    WITH aggregated_items AS (
      SELECT product_id, SUM(quantity) as total_quantity
      FROM order_items
      WHERE order_id = $1
      GROUP BY product_id
    )
    INSERT INTO inventories (store_id, product_id, booked)
    SELECT o.store_id, ai.product_id, ai.total_quantity
    FROM aggregated_items ai
    JOIN orders o ON o.id = $1
    ON CONFLICT (store_id, product_id) DO UPDATE
    SET booked = inventories.booked + EXCLUDED.booked
  `, [order_id]);
}

async function inventoryUnbookForOrder(db, order_id) {
  await db.query(`
    WITH aggregated_items AS (
      SELECT product_id, SUM(quantity) as total_quantity
      FROM order_items
      WHERE order_id = $1
      GROUP BY product_id
    )
    UPDATE inventories i
    SET booked = GREATEST(i.booked - ai.total_quantity, 0)
    FROM aggregated_items ai
    WHERE
      i.store_id = (SELECT store_id FROM orders WHERE id = $1) AND
      i.product_id = ai.product_id
  `, [order_id]);
}

exports.normalizeStatusForStorage = normalizeStatusForStorage;
exports.normalizeStatusForResponse = normalizeStatusForResponse;
exports.isPendingStatus = isPendingStatus;

exports.acceptOrder = async (db, order_id) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);
  if (!order) throw new ServerError('NOT_FOUND', 'Order not found');
  if (!isPendingStatus(order.status)) throw new ServerError('ERROR', 'Order is already confirmed');

  const orderItems = await db.queryAll('SELECT product_id, quantity FROM order_items WHERE order_id = $1', [order_id]);
  const productIds = orderItems.map((item) => item.product_id);

  if (productIds.length === 0) {
    throw new ServerError('ERROR', 'Order items not found');
  }

  const dbProducts = await db.queryAll(`
    SELECT
      p.*,
      COALESCE(i.stock, 0) AS stock
    FROM products p
    LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $1
    WHERE p.id = ANY($2)
  `, [order.store_id, productIds]);

  inventoryCheck(dbProducts, orderItems.map((item) => ({ id: item.product_id, quantity: Number(item.quantity) || 0 })));

  await inventoryOutForOrder(db, order_id);
  await inventoryBookForOrder(db, order_id);

  await db.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', ['accept', order_id]);
};

exports.rejectOrder = async (db, order_id) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);
  if (!order) throw new ServerError('NOT_FOUND', 'Order not found');
  if (!isPendingStatus(order.status)) throw new ServerError('ERROR', 'Order is already confirmed');

  await db.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', ['reject', order_id]);
};

exports.updateOrder = async (db, order_id, data) => {
  const {
    date,
    party_id,
    products,
    discount,
    cash_discount,
    tax,
    remark,
    additional_charges,
    status,
  } = data;

  const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);
  if (!order) throw new ServerError('NOT_FOUND', 'Order not found');

  const existingStatus = normalizeStatusForStorage(order.status);
  const nextStatus = normalizeStatusForStorage(status || existingStatus);
  const nextPartyId = party_id || order.party_id;

  if (STOCK_DEDUCT_STATUSES.includes(existingStatus)) {
    await inventoryInForOrder(db, order_id);
  }

  if (BOOKED_STATUSES.includes(existingStatus)) {
    await inventoryUnbookForOrder(db, order_id);
  }

  if (order.sale_bill) {
    await addPartyBalance(db, order.party_id, Number(order.total_amount) || 0);
  }

  await db.query('DELETE FROM order_items WHERE order_id = $1', [order_id]);

  const normalizedProducts = sanitizeProducts(products);
  const uniqueProductIds = [...new Set(normalizedProducts.map((product) => product.id))];

  const dbProducts = await db.queryAll(`
    SELECT
      p.*,
      COALESCE(i.stock, 0) AS stock
    FROM products p
    LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $1
    WHERE p.id = ANY($2)
  `, [order.store_id, uniqueProductIds]);

  if (dbProducts.length !== uniqueProductIds.length) throw new ServerError('ERROR', 'Product not found');

  inventoryCheck(dbProducts, normalizedProducts);

  const normalizedCharges = sanitizeAdditionalCharges(additional_charges);
  const orderItems = calculateOrderItems(normalizedProducts);
  const { subTotal, total } = calculateOrderTotals(orderItems, Number(discount) || 0, Number(cash_discount) || 0, Number(tax) || 0, normalizedCharges);

  const updatedOrder = await db.namedQueryOne(`
      UPDATE orders
      SET
        party_id = $party_id,
        date = COALESCE($date, date),
        subtotal = $subtotal,
        discount = $discount,
        cash_discount = $cash_discount,
        tax = $tax,
        total_amount = $total_amount,
        additional_charges = $additional_charges,
        remark = $remark,
        status = $status,
        type = 'sale',
        updated_at = NOW()
      WHERE id = $order_id
      RETURNING *
    `, {
    order_id,
    party_id: nextPartyId,
    date,
    subtotal: subTotal,
    discount: Number(discount) || 0,
    cash_discount: Number(cash_discount) || 0,
    tax: Number(tax) || 0,
    total_amount: total,
    additional_charges: normalizedCharges,
    remark: remark || '',
    status: nextStatus,
  });

  await insertOrderItems(db, order_id, orderItems);

  if (STOCK_DEDUCT_STATUSES.includes(nextStatus)) {
    await inventoryOutForOrder(db, order_id);
  }

  if (BOOKED_STATUSES.includes(nextStatus)) {
    await inventoryBookForOrder(db, order_id);
  }

  if (order.sale_bill) {
    await addPartyBalance(db, nextPartyId, -total);
  }

  return updatedOrder;
};

exports.updateOrderStatus = async (db, order_id, status) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);
  if (!order) throw new ServerError('NOT_FOUND', 'Order not found');

  const currentStatus = normalizeStatusForStorage(order.status);
  const nextStatus = normalizeStatusForStorage(status);

  if (isPendingStatus(currentStatus) || currentStatus === 'reject') {
    throw new ServerError('ERROR', 'Cannot change status of a processing or rejected order. Accept it first.');
  }

  if (currentStatus === 'delivered') {
    throw new ServerError('ERROR', 'Cannot change status of a delivered order.');
  }

  if (currentStatus === 'cancelled') {
    throw new ServerError('ERROR', 'Cannot change status of a cancelled order.');
  }

  if (order.sale_bill && nextStatus === 'cancelled') {
    throw new ServerError('ERROR', 'Cannot cancel an order with a generated sale bill.');
  }

  if (!['out_for_delivery', 'delivered', 'cancelled'].includes(nextStatus)) {
    throw new ServerError('ERROR', 'Invalid status transition');
  }

  if (nextStatus === 'cancelled' && ['accept', 'out_for_delivery'].includes(currentStatus)) {
    await inventoryInForOrder(db, order_id);
    await inventoryUnbookForOrder(db, order_id);
  }

  if (nextStatus === 'delivered' && ['accept', 'out_for_delivery'].includes(currentStatus)) {
    await inventoryUnbookForOrder(db, order_id);
  }

  await db.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [nextStatus, order_id]);
};

exports.generateSaleBill = async (db, order_id, generatedBy) => {
  const order = await db.queryOne('SELECT * FROM orders WHERE id = $1', [order_id]);

  if (!order) throw new ServerError('NOT_FOUND', 'Order not found');
  if (order.sale_bill) throw new ServerError('ERROR', 'Sale bill has already been generated for this order');

  const orderStatus = normalizeStatusForStorage(order.status);
  if (['processing', 'pending', 'reject', 'cancelled'].includes(orderStatus)) {
    throw new ServerError('ERROR', 'Sale bill cannot be generated for this order status');
  }

  const orderItemColumnsList = await db.queryAll(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'order_items'
  `);
  const orderItemColumns = new Set(orderItemColumnsList.map((row) => row.column_name));

  const hasItemColumn = (column) => orderItemColumns.has(column);
  const itemDiscountExpr = hasItemColumn('discount') ? 'COALESCE(discount, 0)' : '0::numeric';
  const itemTotalExpr = hasItemColumn('total') ? 'COALESCE(total, price * quantity)' : '(price * quantity)';
  const itemRemarkExpr = hasItemColumn('remark') ? 'remark' : "''::text";

  const orderItems = await db.queryAll(`
    SELECT
      product_id,
      price,
      quantity,
      ${itemDiscountExpr} AS discount,
      ${itemTotalExpr} AS total,
      ${itemRemarkExpr} AS remark
    FROM order_items
    WHERE order_id = $1
  `, [order_id]);

  if (orderItems.length === 0) {
    throw new ServerError('ERROR', 'Order has no items');
  }

  // On sale bill generation, release any booked stock for this order.
  // This keeps booked quantity aligned even when bill is generated directly from accepted orders.
  await inventoryUnbookForOrder(db, order_id);

  const transactionColumnsList = await db.queryAll(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'transactions'
  `);
  const transactionColumns = new Set(transactionColumnsList.map((row) => row.column_name));
  const hasTransactionMeta = transactionColumns.has('meta');

  const transaction = await db.namedQueryOne(`
    INSERT INTO transactions
      (serial_number, store_id, type, date, party_id, sub_total, cash_discount, discount, tax, total, remark,
       additional_charges, created_by, updated_by${hasTransactionMeta ? ', meta' : ''})
    VALUES
      (
        (SELECT COALESCE(MAX(serial_number), 0) + 1 FROM transactions WHERE store_id = $store_id AND type = 'sale'),
        $store_id,
        'sale',
        $date,
        $party_id,
        $sub_total,
        $cash_discount,
        $discount,
        $tax,
        $total,
        $remark,
        $additional_charges,
        $created_by,
        $updated_by${hasTransactionMeta ? ', $meta' : ''}
      )
    RETURNING id
  `, {
    store_id: order.store_id,
    date: order.date || order.created_at,
    party_id: order.party_id,
    sub_total: Number(order.subtotal) || 0,
    cash_discount: Number(order.cash_discount) || 0,
    discount: Number(order.discount) || 0,
    tax: Number(order.tax) || 0,
    total: Number(order.total_amount) || 0,
    remark: order.remark || '',
    additional_charges: Array.isArray(order.additional_charges) ? order.additional_charges : [],
    created_by: generatedBy || order.created_by || order.user_id,
    updated_by: generatedBy || order.updated_by || order.user_id,
    meta: hasTransactionMeta ? { order_id } : undefined,
  });

  const pm = Database.parameter();
  const values = orderItems.map((item) => `(
      ${pm.i(transaction.id)},
      ${pm.i(item.product_id)},
      ${pm.i(Number(item.price) || 0)}::numeric,
      ${pm.i(Number(item.quantity) || 0)}::numeric,
      ${pm.i(Number(item.discount) || 0)}::numeric,
      ${pm.i(Number(item.total) || 0)}::numeric,
      ${pm.i(item.remark || '')}
    )`);

  await db.queryAll(`
    INSERT INTO transaction_items (transaction_id, product_id, price, quantity, discount, total, remark)
    VALUES ${values.join(',')}
  `, pm.values);

  await addPartyBalance(db, order.party_id, -(Number(order.total_amount) || 0));

  await db.query(
    'UPDATE orders SET sale_bill = true, transaction_id = $1, updated_at = NOW() WHERE id = $2',
    [transaction.id, order_id],
  );

  return transaction.id;
};
