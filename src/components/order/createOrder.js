const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');
const OrderService = require('./order.service');

exports.validationSchema = {
    params: Joi.object({
        store_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        party_id: Schema.uuid().required(),
        date: Joi.date().iso().required(),
        products: Joi.array().items(
            Joi.object({
                id: Schema.uuid().required(),
                price: Joi.number().min(0).required(),
                quantity: Joi.number().greater(0).required(),
                discount: Joi.number().min(0).max(100).default(0),
                remark: Joi.string().max(1000).allow(''),
            })
        ).min(1).required(),
        discount: Joi.number().min(0).max(100).default(0),
        cash_discount: Joi.number().min(0).default(0),
        tax: Joi.number().min(0).default(0),
        remark: Joi.string().max(1000).allow(''),
        status: Joi.string()
            .valid('accept', 'reject', 'pending', 'processing', 'out_for_delivery', 'delivered', 'cancelled')
            .default('accept'),
        type: Joi.string().default('sale'),
    }),
};

function calculateOrderItems(products) {
    return products.map((product) => {
        const lineTotal =
            (product.price - (product.price * product.discount) / 100) *
            product.quantity;

        return {
            product_id: product.id,
            price: product.price,
            quantity: product.quantity,
            discount: product.discount,
            total: lineTotal,
            remark: product.remark || '',
        };
    });
}

function calculateOrderTotals(items, discount, cash_discount, tax) {
    const subTotal = items.reduce((acc, item) => acc + item.total, 0);

    const percentageDiscountAmount = subTotal * (discount / 100);
    const afterDiscount = subTotal - percentageDiscountAmount - cash_discount;

    if (afterDiscount < 0) {
        throw new ServerError('ERROR', 'Total amount cannot be negative');
    }

    const taxAmount = afterDiscount * (tax / 100);
    const total = afterDiscount + taxAmount;

    return { subTotal, total };
}

exports.controller = async (req, res, next) => {
    const { store_id } = req.params;

    const {
        party_id,
        payment_method, // ✅ NOW INCLUDED
        date,
        products,
        discount = 0,
        cash_discount = 0,
        tax = 0,
        remark,
        status,
        type,
    } = req.body;

    const db = await Database.getConnection();

    try {
        req.user.permissionCheck(store_id, 'transaction.create');
        const requestedStatus = OrderService.normalizeStatusForStorage(status || 'accept');

        let order;

        try {
            await db.query('BEGIN');

            // 🔒 Lock store row (serialize order number)
            await db.query('SELECT id FROM stores WHERE id = $1 FOR UPDATE', [store_id]);

            // 🔢 Generate next order number
            const orderNumResult = await db.queryOne(`
                SELECT COALESCE(
                    MAX(
                        CASE
                            WHEN regexp_replace(order_number, '[^0-9]', '', 'g') <> ''
                            THEN regexp_replace(order_number, '[^0-9]', '', 'g')::bigint
                            ELSE NULL
                        END
                    ),
                    0
                ) + 1 AS next_number
                FROM orders
                WHERE store_id = $1
            `, [store_id]);

            const nextNumber = Number(orderNumResult.next_number || 1);
            const order_number = `ORD-${String(nextNumber).padStart(6, '0')}`;

            const normalizedProducts = products.map((p) => ({
                id: p.id,
                price: Number(p.price),
                quantity: Number(p.quantity),
                discount: Number(p.discount || 0),
                remark: p.remark || '',
            }));

            const uniqueProductIds = [...new Set(normalizedProducts.map(p => p.id))];

            // 🔒 Lock inventory rows directly
            const inventoryRows = await db.queryAll(`
                SELECT product_id, stock
                FROM inventories
                WHERE store_id = $1
                AND product_id = ANY($2)
                FOR UPDATE
            `, [store_id, uniqueProductIds]);

            if (inventoryRows.length !== uniqueProductIds.length) {
                throw new ServerError('ERROR', 'One or more products not found in inventory');
            }

            const inventoryMap = {};
            inventoryRows.forEach(row => {
                inventoryMap[row.product_id] = Number(row.stock);
            });

            const productQuantityMap = {};
            normalizedProducts.forEach(p => {
                productQuantityMap[p.id] =
                    (productQuantityMap[p.id] || 0) + p.quantity;
            });

            for (const productId of uniqueProductIds) {
                if ((productQuantityMap[productId] || 0) > (inventoryMap[productId] || 0)) {
                    throw new ServerError('ERROR', `Insufficient stock for product ${productId}`);
                }
            }

            const orderItems = calculateOrderItems(normalizedProducts);
            const { subTotal, total } = calculateOrderTotals(
                orderItems,
                discount,
                cash_discount,
                tax
            );

            // ✅ INSERT NOW INCLUDES payment_method
            order = await db.namedQueryOne(`
                INSERT INTO orders
                (
                    order_number,
                    store_id,
                    party_id,
                    payment_method,
                    date,
                    subtotal,
                    discount,
                    total_amount,
                    remark,
                    status,
                    type,
                    "from",
                    sale_bill
                )
                VALUES
                (
                    $order_number,
                    $store_id,
                    $party_id,
                    $payment_method,
                    $date,
                    $subtotal,
                    $discount,
                    $total_amount,
                    $remark,
                    $status,
                    $type,
                    'web',
                    false
                )
                RETURNING *
            `, {
                order_number,
                store_id,
                party_id,
                payment_method: "cash", // ✅ PASSED
                date: date || new Date().toISOString(),
                subtotal: subTotal,
                discount,
                total_amount: total,
                remark: remark || '',
                status: requestedStatus,
                type: type || 'sale',
            });

            const order_id = order.id;

            const pm = Database.parameter();
            const orderItemsValues = orderItems.map(item => `(
                ${pm.i(order_id)},
                ${pm.i(item.product_id)},
                ${pm.i(item.quantity)},
                ${pm.i(item.price)}::numeric
            )`);

            if (orderItemsValues.length > 0) {
                await db.queryAll(`
                    INSERT INTO order_items
                    (order_id, product_id, quantity, price)
                    VALUES ${orderItemsValues.join(',')}
                `, pm.values);
            }

            const STOCK_DEDUCT_STATUSES = ['accept', 'out_for_delivery', 'delivered'];
            const BOOKED_STATUSES = ['accept', 'out_for_delivery'];

            // Deduct stock
            if (STOCK_DEDUCT_STATUSES.includes(requestedStatus)) {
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
                    WHERE i.store_id = $2
                    AND i.product_id = ai.product_id
                `, [order_id, store_id]);
            }

            if (BOOKED_STATUSES.includes(requestedStatus)) {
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

            await db.query('COMMIT');

        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        }

        res.status(201).json(order);

    } catch (error) {
        next(error);
    } finally {
        db.release();
    }
};