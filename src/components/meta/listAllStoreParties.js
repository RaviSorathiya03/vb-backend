const Joi = require('joi');
const Schema = require('@/config/validationSchema');

// List Parties

exports.validationSchema = {
  query: Joi.object({
    offset: Schema.pagination.offset(),
    limit: Schema.pagination.limit(),
    search: Joi.string().allow('').default(''),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { offset, limit, search } = req.customQuery;

  const parties = await db.queryAll(`
        SELECT
          p.*,
          json_build_object(
            'id', s.id,
            'name', s.name,
            'address', s.address
          ) AS store

        FROM parties p
        LEFT JOIN stores s ON s.id = p.store_id
        WHERE
          (
            p.name ILIKE '%' || $1 || '%' OR
            p.phone_number ILIKE '%' || $1 || '%'
          )
        OFFSET $2 LIMIT $3
      `, [search, offset, limit]);

  res.status(200).json(parties);
};
