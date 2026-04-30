const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
    params: Joi.object({
        store_id: Schema.uuid().required(),
    }),

    body: Joi.object({
        product_id: Schema.uuid().required(),
        max_order_quantity_percent: Joi.number().min(0).max(100).allow(null).optional(),
    }),
};

exports.controller = async (req, res, next) => {
    const { store_id } = req.params;
    const { product_id, max_order_quantity_percent } = req.body;

    req.user.permissionCheck(store_id, 'inventory.update');

    const db = await Database.getConnection();

    try {
        await db.query(`
            INSERT INTO inventories (store_id, product_id, max_order_quantity_percent, stock)
            VALUES ($1, $2, $3, 0)
            ON CONFLICT (store_id, product_id) DO UPDATE
            SET max_order_quantity_percent = EXCLUDED.max_order_quantity_percent
        `, [store_id, product_id, max_order_quantity_percent]);

        res.status(204).end();
    } finally {
        db.release();
    }
};
