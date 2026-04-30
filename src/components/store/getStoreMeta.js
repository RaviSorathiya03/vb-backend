const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

/**
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;

  const store = await db.queryOne(`
    SELECT meta
    FROM stores
    WHERE id = $1
  `, [store_id]);

  if (!store) throw new ServerError('NOT_FOUND', 'Store not found');

  res.status(200).json(store.meta);
};
