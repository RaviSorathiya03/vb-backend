const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list reminders

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    party_id: Schema.uuid(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { party_id } = req.query;

  req.user.permissionCheck(store_id, 'reminder.read');

  const db = await Database.getConnection();

  try {
    const reminders = await db.queryAll(`
      SELECT
        r.*,

        CASE
          WHEN r.party_id IS NULL THEN NULL
          ELSE JSON_BUILD_OBJECT(
            'id', p.id,
            'name', p.name,
            'phone_number', p.phone_number
          )
        END as party
      FROM reminders r
      LEFT JOIN parties p ON r.party_id = p.id
      WHERE r.store_id = $1 AND ($2::uuid IS NULL OR r.party_id = $2)
    `, [store_id, party_id]);

    res.status(200).json(reminders);
  } finally {
    db.release();
  }
};
