const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// List Parties

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    offset: Schema.pagination.offset(),
    limit: Schema.pagination.limit(),
    search: Joi.string().allow('').default(''),
    type: Joi.string().valid('customer', 'supplier', 'store').optional(),
    priority_type: Joi.string().valid('a', 'b', 'c').optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { offset, limit, search, type, priority_type } = req.customQuery;

  const db = await Database.getConnection();

  try {
    req.user.permissionCheck(store_id, 'party.read');

    let whereClause = 'where store_id = $store_id ';
    if (type) whereClause += 'and type = $type ';
    if (search) {
      whereClause += `
      AND (
            name ILIKE '%' || $search || '%' OR
            phone_number ILIKE '%' || $search || '%'
          )
    `;
    }

    if (priority_type) whereClause += 'and priority_type = $priority_type ';

    const parties = await db.namedQueryAll(`
        SELECT
          *
        FROM parties
        ${whereClause}
        ORDER BY name ASC
        OFFSET $offset LIMIT $limit
      `, {
      limit,
      offset,
      store_id,
      type,
      search,
    });

    res.status(200).json(parties);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
