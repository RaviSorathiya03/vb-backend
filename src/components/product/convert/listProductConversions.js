const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

exports.validationSchema = {
  query: Joi.object({
    offset: Schema.pagination.offset(),
    limit: Schema.pagination.limit(),
    store_id: Schema.uuid().required(),
    search: Joi.string().trim().max(255).allow('', null)
      .default('')
      .optional(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { offset, limit, store_id, search } = req.customQuery;

  const pm = Database.parameter();

  req.user.permissionCheck(store_id, 'productConversion.read');

  let where = ` store_id = ${pm.i(store_id)} `;

  if (search) where += ` AND (p.name ILIKE ${pm.i(`%${search}%`)} OR p.code ILIKE ${pm.i(`%${search}%`)}) `;

  const productConversions = await db.queryAll(`
    SELECT
      pc.*,
      json_build_object(
        'id', p.id,
        'name', p.name,
        'code', p.code
      ) as product
    FROM
    product_conversions pc
    left join products p on p.id = pc.product_id
    WHERE ${where}
    ORDER BY p.name ASC
    LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
  `, pm.values);

  res.status(200).json(productConversions);
};
