const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Whatsapp = require('@/service/whatsapp');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;

  req.user.permissionCheck(store_id);

  const store = await db.queryOne('SELECT * FROM stores WHERE id = $1', [store_id]);

  store.whatsapp = store.whatsapp_id ? Whatsapp.getClient(store.whatsapp_id) : null;

  res.status(200).json(store);

};
