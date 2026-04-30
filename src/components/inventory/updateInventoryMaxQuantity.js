const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
    params: Joi.object({
        store_id: Schema.uuid().required(),
    }),

    body: Joi.object({
        product_id: Schema.uuid().required(),
        max_quantity: Joi.number().min(0).allow(null).optional(),
    }),
};

exports.controller = async (req, res, next) => {
    const { store_id } = req.params;
    const { product_id, max_quantity } = req.body;

    req.user.permissionCheck(store_id, 'inventory.update');

    const db = await Database.getConnection();

    try {
        // We use INSERT ... ON CONFLICT just in case the inventory row doesn't exist yet,
        // though typically it would exist if we are setting limits.
        // If it doesn't exist, we insert with stock=0
        await db.query(`
      INSERT INTO inventories (store_id, product_id, max_quantity, stock)
      VALUES ($1, $2, $3, 0)
      ON CONFLICT (store_id, product_id) DO UPDATE
      SET max_quantity = EXCLUDED.max_quantity
    `, [store_id, product_id, max_quantity]);

        res.status(204).end();
    } finally {
        db.release();
    }
};
