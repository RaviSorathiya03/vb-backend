const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// List Notifications

exports.validationSchema = {
    query: Joi.object({
        offset: Schema.pagination.offset(),
        limit: Schema.pagination.limit(),
    }),
};

exports.controller = async (req, res, next, db) => {
    const { offset = 0, limit = 30 } = req.customQuery;
    const pm = Database.parameter();

    const notifications = await db.queryAll(`
    SELECT
      n.*,
      json_build_object(
        'id', p.id,
        'name', p.name,
        'code', p.code
      ) AS product
    FROM notifications n
    JOIN product_launches pl ON n.product_launch_id = pl.id
    JOIN products p ON pl.product_id = p.id
    WHERE n.pushed_at IS NOT NULL 
      AND n.visible_from <= NOW() 
      AND n.visible_upto > NOW()
    ORDER BY n.pushed_at DESC
    OFFSET ${pm.i(offset)} LIMIT ${pm.i(limit)}
  `, pm.values);

    res.status(200).json(notifications);
};
