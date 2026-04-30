const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// create inventory transaction

exports.validationSchema = {

  body: Joi.object({
    store_id: Schema.uuid().required(),
    product_id: Schema.uuid().required(),
    type: Joi.string().valid('in', 'out').required(),
    quantity: Joi.number().greater(0).required(),
    remark: Joi.string().max(500).allow('').optional(),
  }),
};

exports.controller = async (req, res, next) => {

  const { product_id, type, quantity, remark, store_id } = req.body;

  const db = await Database.getConnection();

  try {
    req.user.permissionCheck(store_id, 'inventory.create');

    try {

      await db.query('BEGIN');

      const transaction = await db.queryOne(`
        INSERT INTO inventory_transactions (store_id, product_id, type, quantity, remark, created_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `, [store_id, product_id, type, quantity, remark, req.user.id]);

      if (type === 'in') {
        await db.query(`
          INSERT INTO inventories (store_id, product_id, stock, max_quantity)
          VALUES ($1, $2, $3, $3) ON CONFLICT (store_id, product_id) DO UPDATE
          SET stock = inventories.stock + $3,
              max_quantity = GREATEST(inventories.stock + $3, COALESCE(inventories.max_quantity, 0))
        `, [store_id, product_id, quantity]);
      } else {
        await db.query(`
          INSERT INTO inventories (store_id, product_id, stock)
          VALUES ($1, $2, $3) ON CONFLICT (store_id, product_id) DO NOTHING
        `, [store_id, product_id, 0]);

        await db.query(`
          UPDATE inventories
          SET stock = stock - $1
          WHERE store_id = $2 AND product_id = $3
        `, [quantity, store_id, product_id]);
      }

      await db.query('COMMIT');

      res.status(200).json(transaction);

    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }

  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
