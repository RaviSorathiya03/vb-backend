const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    product_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { product_id } = req.params;
  await db.query('delete from products where id = $1', [product_id]);
  res.status(204).end();
};
