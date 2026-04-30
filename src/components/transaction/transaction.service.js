const ServerError = require('@/utils/serverError');
const Database = require('@/service/database');

// #region Inventory Check ===========================
function inventoryCheck(dbProducts, products) {
  dbProducts.forEach((dbProduct) => {
    const sameItems = products.filter((p) => p.id === dbProduct.id);
    if (sameItems.length === 0) throw new ServerError('NOT_FOUND', 'Product not found');

    const totalQuantity = sameItems.reduce((acc, item) => acc + item.quantity, 0);

    // In Available Stock Model, 'stock' column ALREADY represents (Physical - Booked)
    if (totalQuantity > dbProduct.stock) {
      throw new ServerError('ERROR', `Product '${dbProduct.name}' out of stock. You requested total ${totalQuantity} but only ${dbProduct.stock} is available`, {
        message: `Product '${dbProduct.name}' out of stock. You requested total ${totalQuantity} but only ${dbProduct.stock} is available`,
        product: {
          id: dbProduct.id,
          name: dbProduct.name,
          stock: dbProduct.stock, // This is available stock
          requested_quantity: totalQuantity,
        },
      });
    }
  });
}

// #region Insert Transaction Items ===========================
async function insertTransactionItems(db, transaction_id, transactionItems) {
  const pm = Database.parameter();

  const transactionItemsValues = transactionItems.map((item) => `(
    ${pm.i(transaction_id)},
    ${pm.i(item.product_id)},
    ${pm.i(item.price)}::numeric,
    ${pm.i(item.quantity)}::numeric,
    ${pm.i(item.discount)}::numeric,
    ${pm.i(item.total)}::numeric,
    ${pm.i(item.remark)}
  )`);

  await db.queryAll(`
    INSERT INTO transaction_items (transaction_id, product_id, price, quantity, discount, total, remark)
    VALUES ${transactionItemsValues.join(',')}
  `, pm.values);
}

// #region Add Party Balance ===========================
async function addPartyBalance(db, party_id, amount) {
  await db.query('UPDATE parties SET balance = balance + $1 WHERE id = $2', [amount, party_id]);
}

// #region Calculate Transaction Products ===========================
function calculateTransactionProducts(products) {
  return products.map((product) => ({
    product_id: product.id,
    price: product.price,
    quantity: product.quantity,
    discount: product.discount,
    total: (product.price - ((product.price * product.discount) / 100)) * product.quantity,
    remark: product.remark,
  }));
}

// #region Inventory in for Transaction ===========================
async function inventoryInForTransaction(db, transaction_id) {
  await db.query(`
    WITH aggregated_items AS (
      SELECT product_id, SUM(quantity) as total_quantity
      FROM transaction_items
      WHERE transaction_id = $1
      GROUP BY product_id
    )
    INSERT INTO inventories (store_id, product_id, stock, max_quantity)
    SELECT t.store_id, ai.product_id, ai.total_quantity,
           CASE WHEN t.type = 'purchase' THEN ai.total_quantity ELSE 0 END as max_quantity
    FROM aggregated_items ai
    JOIN transactions t ON t.id = $1
    ON CONFLICT (store_id, product_id) DO UPDATE
    SET stock = inventories.stock + EXCLUDED.stock,
        max_quantity = CASE WHEN (SELECT type FROM transactions WHERE id = $1) = 'purchase'
                            THEN GREATEST(inventories.stock + EXCLUDED.stock, COALESCE(inventories.max_quantity, 0))
                            ELSE COALESCE(inventories.max_quantity, 0) END
  `, [transaction_id]);
}

// #region Inventory out for Transaction ===========================
async function inventoryOutForTransaction(db, transaction_id) {
  await db.query(`
    INSERT INTO inventories (store_id, product_id, stock)
    SELECT t.store_id, ti.product_id, 0 as stock
    FROM transaction_items ti
    LEFT JOIN transactions t ON t.id = ti.transaction_id
    WHERE t.id = $1
    ON CONFLICT (store_id, product_id) DO NOTHING
  `, [transaction_id]);

  await db.query(`
    WITH aggregated_items AS (
      SELECT product_id, SUM(quantity) as total_quantity
      FROM transaction_items
      WHERE transaction_id = $1
      GROUP BY product_id
    )
    UPDATE inventories i
    SET
      stock = i.stock - ai.total_quantity,
      max_quantity = COALESCE(i.max_quantity, 0)
    FROM aggregated_items ai
    JOIN transactions t ON t.id = $1
    WHERE
      i.store_id = t.store_id AND
      i.product_id = ai.product_id
  `, [transaction_id]);
}



// #region Create New Arrivals for Purchase ===========================
async function createNewArrivalForPurchase(db, transaction_id, store_id) {
  // Fetch only unique item combinations from the latest purchase for this transaction
  const uniqueProducts = await db.queryAll(`
    SELECT DISTINCT p.id as product_id, p.name
    FROM transaction_items ti
    JOIN products p ON ti.product_id = p.id
    WHERE ti.transaction_id = $1
  `, [transaction_id]);

  if (!uniqueProducts || uniqueProducts.length === 0) return;

  const productIds = uniqueProducts.map((p) => p.product_id);
  const title = "New Arrival";

  // Fixed timings based on priorities (FOR TESTING: minutes)
  const priorityOffsetsMinutes = {
    'a': { from: 0, upto: 2 },  // Visible only minutes 0-2
    'b': { from: 2, upto: 4 },  // Visible only minutes 2-4
    'c': { from: 4, upto: 6 }   // Visible from minute 4 until 2 days (48h) later
  };

  const now = new Date();

  for (const [priority, offsets] of Object.entries(priorityOffsetsMinutes)) {
    const fromDate = new Date(now.getTime() + (offsets.from * 60 * 1000));
    const uptoDate = new Date(now.getTime() + (offsets.upto * 60 * 1000));

    await db.query(`
      INSERT INTO new_arrival(
        product_ids, title, priority_type, visible_from, visible_upto, transaction_id, store_id
      ) VALUES($1, $2, $3, $4, $5, $6, $7)
    `, [
      productIds, title, priority, fromDate, uptoDate, transaction_id, store_id
    ]);
  }
}

// #region Create Transaction ===========================
exports.createTransaction = async (db, store_id, data) => {
  const {
    type, date, party_id, products, discount,
    cash_discount, tax, remark, additional_charges,
    stock_transfer_id, created_by,
  } = data;

  const uniqueProductIds = [...new Set(products.map((product) => product.id))];

  const dbProducts = await db.queryAll(`
    SELECT
      p.*,
      COALESCE(i.stock, 0) AS stock,
      COALESCE(i.booked, 0) AS booked
    FROM products p
    LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $1
    WHERE p.id = ANY($2)
  `, [store_id, uniqueProductIds]);

  if (dbProducts.length !== uniqueProductIds.length) {
    throw new ServerError('ERROR', 'Product not found');
  }

  if (['sale', 'purchase_return', 'stock_send'].includes(type)) {
    inventoryCheck(dbProducts, products);
  }

  const transactionItems = calculateTransactionProducts(products);

  const subTotal = transactionItems.reduce((acc, item) => acc + item.total, 0);
  let total = subTotal - (subTotal * (discount / 100)) - cash_discount;
  total += ((total * tax) / 100);
  total += additional_charges.reduce((acc, item) => acc + item.amount, 0);

  // FIXED: Removed trailing commas inside INSERT INTO and VALUES clauses
  const transaction = await db.namedQueryOne(`
    INSERT INTO transactions (
      serial_number,
      store_id, type, date, party_id, sub_total, discount,
      cash_discount, tax, total, additional_charges, remark,
      created_by, stock_transfer_id
    )
    VALUES (
      (SELECT COALESCE(MAX(serial_number), 0) + 1 FROM transactions WHERE store_id = $store_id and type = $type),
      $store_id, $type, $date, $party_id, $sub_total, $discount,
      $cash_discount, $tax, $total, $additional_charges, $remark,
      $created_by, $stock_transfer_id
    )
    RETURNING *
  `, {
    store_id, type, date, party_id, sub_total: subTotal,
    discount, cash_discount, tax, total, additional_charges,
    remark, created_by, stock_transfer_id,
  });

  await insertTransactionItems(db, transaction.id, transactionItems);

  if (['sale', 'purchase_return', 'stock_send'].includes(type)) {
    // FOR SALES (OUTBOUND): Deduct from AVAILABLE stock
    await inventoryOutForTransaction(db, transaction.id);
  } else {
    // FOR PURCHASES (INBOUND):
    await inventoryInForTransaction(db, transaction.id);
    await addPartyBalance(db, party_id, total);

    if (type === 'purchase') {
      await createNewArrivalForPurchase(db, transaction.id, store_id);
    }
  }

  // Debit the party balance for sales immediately
  if (type === 'sale') {
    await addPartyBalance(db, party_id, -total);

    const order = await db.queryOne(`
      INSERT INTO orders (
        order_number, store_id, party_id, status, subtotal, discount,
        total_amount, payment_method, type, date, cash_discount, tax,
        additional_charges, remark, created_by, updated_by, transaction_id
      )
      VALUES (
        $1, $2, $3, 'accept', $4, $5, $6, 'cash', $7, $8, $9, $10, $11, $12, $13, $13, $14
      )
      RETURNING id
    `, [
      transaction.serial_number.toString(), transaction.store_id, transaction.party_id,
      transaction.sub_total, transaction.discount, transaction.total,
      transaction.type, transaction.date, transaction.cash_discount,
      transaction.tax, transaction.additional_charges, transaction.remark,
      transaction.created_by, transaction.id,
    ]);

    const pm = Database.parameter();

    const orderItemsValues = transactionItems.map((item) => `(
      ${pm.i(order.id)},
      ${pm.i(item.product_id)},
      ${pm.i(item.quantity)}::numeric,
      ${pm.i(item.price)}::numeric,
      ${pm.i(item.discount)}::numeric,
      ${pm.i(item.total)}::numeric,
      ${pm.i(item.remark)}
    )`);

    await db.queryAll(`
      INSERT INTO order_items (order_id, product_id, quantity, price, discount, total, remark)
      VALUES ${orderItemsValues.join(',')}
    `, pm.values);
  }

  return transaction;
};

// #region Update Transaction ===========================
exports.updateTransaction = async (db, transaction_id, data) => {
  const {
    date, party_id, products, discount, cash_discount,
    tax, remark, additional_charges, updated_by, type,
  } = data;

  const existingTransaction = await db.queryOne('SELECT * FROM transactions WHERE id = $1', [transaction_id]);
  if (!existingTransaction) throw new ServerError('NOT_FOUND', 'Transaction not found');

  if (existingTransaction.type === 'stock_receive') {
    throw new ServerError('ERROR', 'You are not allowed to update stock receive transaction');
  }

  if (existingTransaction.type === 'stock_send') {
    if (!existingTransaction.stock_transfer_id) {
      throw new ServerError('ERROR', 'Stock transfer id is required');
    }

    const stockTransfer = await db.queryOne(
      'SELECT * FROM stock_transfers WHERE id = $1 and sender_store_id = $2',
      [existingTransaction.stock_transfer_id, existingTransaction.store_id]
    );

    if (!stockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');
    if (stockTransfer.status === 'completed' || stockTransfer.purchase_transaction_id) {
      throw new ServerError('ERROR', 'Stock transfer is already completed');
    }
    if (stockTransfer.sender_store_id !== existingTransaction.store_id) {
      throw new ServerError('ERROR', 'You are not allowed to update this transaction');
    }
    if (stockTransfer.sale_transaction_id !== existingTransaction.id) {
      throw new ServerError('ERROR', 'You are not allowed to update this transaction');
    }
  }

  const oldType = existingTransaction.type;
  const newType = type || oldType;
  const newPartyId = party_id || existingTransaction.party_id;

  if (['sale', 'purchase_return', 'stock_send'].includes(oldType)) {
    // REVERT SALE (OUTBOUND)
    await inventoryInForTransaction(db, transaction_id);
    if (oldType === 'sale') {
      await addPartyBalance(db, existingTransaction.party_id, existingTransaction.total);
    }
  } else {
    // REVERT PURCHASE (INBOUND)
    await inventoryOutForTransaction(db, transaction_id);
    await addPartyBalance(db, existingTransaction.party_id, -existingTransaction.total);
  }

  await db.query('DELETE FROM transaction_items WHERE transaction_id = $1', [transaction_id]);

  const uniqueProductIds = [...new Set(products.map((product) => product.id))];

  const dbProducts = await db.queryAll(`
    SELECT
      p.*,
      COALESCE(i.stock, 0) AS stock,
      COALESCE(i.booked, 0) AS booked
    FROM products p
    LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $1
    WHERE p.id = ANY($2)
  `, [existingTransaction.store_id, uniqueProductIds]);

  if (['sale', 'purchase_return', 'stock_send'].includes(newType)) {
    inventoryCheck(dbProducts, products);
  }

  const transactionItems = calculateTransactionProducts(products);

  const subTotal = transactionItems.reduce((acc, item) => acc + item.total, 0);
  let total = subTotal - (subTotal * (discount / 100)) - cash_discount;
  total += ((total * tax) / 100);
  total += additional_charges.reduce((acc, item) => acc + item.amount, 0);

  const setValues = [
    'sub_total = $sub_total',
    'discount = $discount',
    'cash_discount = $cash_discount',
    'tax = $tax',
    'total = $total',
    'additional_charges = $additional_charges',
    'remark = $remark',
    'updated_at = NOW()',
    'updated_by = $updated_by',
    'party_id = $party_id',
  ];

  if (date) setValues.push('date = $date');

  const transaction = await db.namedQueryOne(`
    UPDATE transactions
    SET ${setValues.join(',')}
    WHERE id = $transaction_id
    RETURNING *
  `, {
    transaction_id, party_id: newPartyId, date, sub_total: subTotal,
    discount, cash_discount, tax, total, additional_charges,
    remark, updated_by
  });

  await insertTransactionItems(db, transaction.id, transactionItems);

  if (['sale', 'purchase_return', 'stock_send'].includes(newType)) {
    // APPLY SALE (OUTBOUND)
    await inventoryOutForTransaction(db, transaction_id);
    if (newType === 'sale') {
      await addPartyBalance(db, newPartyId, -total);

      // #region Sync with linked Order ===========================
      const linkedOrder = await db.queryOne(
        `SELECT id FROM orders 
         WHERE transaction_id = $1 
         OR (order_number = $2 AND store_id = $3)`,
        [transaction_id, existingTransaction.serial_number.toString(), existingTransaction.store_id]
      );

      if (linkedOrder) {
        await db.namedQueryOne(`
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
            updated_at = NOW(),
            updated_by = $updated_by
          WHERE id = $order_id
        `, {
          order_id: linkedOrder.id,
          party_id: newPartyId,
          date,
          subtotal: subTotal,
          discount: Number(discount) || 0,
          cash_discount: Number(cash_discount) || 0,
          tax: Number(tax) || 0,
          total_amount: total,
          additional_charges: additional_charges,
          remark: remark || '',
          updated_by,
        });

        await db.query('DELETE FROM order_items WHERE order_id = $1', [linkedOrder.id]);

        const pm = Database.parameter();
        const orderItemsValues = transactionItems.map((item) => `(
          ${pm.i(linkedOrder.id)},
          ${pm.i(item.product_id)},
          ${pm.i(item.quantity)}::numeric,
          ${pm.i(item.price)}::numeric,
          ${pm.i(item.discount)}::numeric,
          ${pm.i(item.total)}::numeric,
          ${pm.i(item.remark)}
        )`);

        if (orderItemsValues.length > 0) {
          await db.queryAll(`
            INSERT INTO order_items (order_id, product_id, quantity, price, discount, total, remark)
            VALUES ${orderItemsValues.join(',')}
          `, pm.values);
        }
      }
      // #endregion
    }
  } else {
    // APPLY PURCHASE (INBOUND)
    await inventoryInForTransaction(db, transaction_id);
    await addPartyBalance(db, newPartyId, total);
    if (newType === 'purchase') {
      await createNewArrivalForPurchase(db, transaction_id, existingTransaction.store_id);
    }
  }

  return transaction;
};

// #region Delete Transaction ===========================
exports.deleteTransaction = async (db, transaction_id) => {
  const existingTransaction = await db.queryOne('SELECT * FROM transactions WHERE id = $1', [transaction_id]);
  if (!existingTransaction) throw new ServerError('NOT_FOUND', 'Transaction not found');

  const oldType = existingTransaction.type;

  if (['sale', 'purchase_return', 'stock_send'].includes(oldType)) {
    // Add back to AVAILABLE stock
    await inventoryInForTransaction(db, transaction_id);
    if (oldType === 'sale') {
      await addPartyBalance(db, existingTransaction.party_id, existingTransaction.total);
    }
  } else {
    await inventoryOutForTransaction(db, transaction_id);
    await addPartyBalance(db, existingTransaction.party_id, -existingTransaction.total);
  }

  await db.query('DELETE FROM transaction_items WHERE transaction_id = $1', [transaction_id]);
  await db.query('DELETE FROM transactions WHERE id = $1', [transaction_id]);
};

exports.generateSaleBill = async (db, transaction_id) => {
  // No-op: sale_bill tracking is removed from database
  return true;
};