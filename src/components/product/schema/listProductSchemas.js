const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

exports.validationSchema = {
  query: Joi.object({
    offset: Schema.pagination.offset(),
    limit: Schema.pagination.limit(),
    search: Joi.string().trim().max(200).allow('')
      .default(''),
  }),
};

exports.controller = async (req, res, next, db) => {

  const { offset, limit, search } = req.customQuery;
  const pm = Database.parameter();

  let whereClause = ' TRUE ';

  if (search) whereClause += ` AND (pro.name ILIKE ${pm.i(`%${search}%`)} OR pro.code ILIKE ${pm.i(`%${search}%`)})`;

  const schemas = await db.queryAll(`
    SELECT
      ps.*,
      json_build_object(
        'id', pro.id,
        'name', pro.name,
        'code', pro.code
      ) as product,
      COALESCE(COUNT(psi.*), 0) as total_items,
      COALESCE(SUM(psi.quantity), 0) as total_quantity,
      COALESCE(SUM(p.purchase_price * psi.quantity), 0) as sub_total,

      CASE WHEN ps.created_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u.id,
          'name', u.name,
          'phone_number', u.phone_number
        )
      END as created_by,

      CASE WHEN ps.updated_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u2.id,
          'name', u2.name,
          'phone_number', u2.phone_number
        )
      END as updated_by

    FROM product_schemas ps
    LEFT JOIN products pro ON ps.product_id = pro.id
    JOIN product_schema_items psi ON ps.id = psi.product_schema_id
    LEFT JOIN products p ON psi.product_id = p.id
    LEFT JOIN users u ON ps.created_by = u.id
    LEFT JOIN users u2 ON ps.updated_by = u2.id
    WHERE ${whereClause}
    GROUP BY ps.id, pro.id, u.id, u2.id, pro.id
    ORDER BY pro.name ASC
    LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
  `, pm.values);

  res.status(200).json(schemas);
};
