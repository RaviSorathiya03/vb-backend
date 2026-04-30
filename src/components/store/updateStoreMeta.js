const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    bill_message_template: Joi.string().trim().max(500).allow(null, ''),
    transaction_message_template: Joi.string().trim().max(500).allow(null, ''),
    other_message_template: Joi.string().trim().max(500).allow(null, ''),
  }),
};

/**
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;

  req.user.permissionCheck(store_id, 'store.profile');

  await db.query(`
    UPDATE stores
    SET meta = $1
    WHERE id = $2
  `, [req.body, store_id]);

  res.status(204).end();
};
