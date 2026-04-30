const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { party_id } = req.params;
  await db.query(`
      delete from parties where id = $1 and type != 'store'
    `, [party_id]);
  res.status(204).end();
};
