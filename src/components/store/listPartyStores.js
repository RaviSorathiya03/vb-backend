const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list party stores

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const db = await Database.getConnection();
  try {
    const parties = await db.queryAll(`
        SELECT
          p.id,
          p.associated_store_id,
          json_build_object(
            'id', s.id,
            'name', s.name,
            'address', s.address,
            'phone_number', s.phone_number
          ) as associated_store
        FROM parties p
        LEFT JOIN stores s ON p.associated_store_id = s.id
        WHERE p.type = 'store' AND p.associated_store_id = $1
      `, [store_id]);

    res.status(200).json(parties);
  } finally {
    db.release();
  }
};
