const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const Whatsapp = require('@/service/whatsapp');
const fileStorage = require('@/service/fileStorage');

// update store

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Schema.name().required(),
    address: Schema.address().required(),
    phone_number: Schema.phoneNumber().required(),
    whatsapp_id: Schema.uuid().allow(null).optional(),
    logo: Schema.fileName().optional(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { name, address, phone_number, whatsapp_id, logo } = req.body;
  if (whatsapp_id && !Whatsapp.isValidWhatsappId(whatsapp_id)) throw new ServerError('INVALID_DATA', 'Invalid WhatsApp ID');

  const existingStore = await db.queryOne(`
    SELECT * FROM stores WHERE id = $1
    `, [store_id]);

  if (!existingStore) throw new ServerError('NOT_FOUND', 'Store not found');

  const newLogo = fileStorage.handleUpdateFile(existingStore.logo, logo);

  try {

    await db.query('BEGIN');

    const store = await db.queryOne(`
          UPDATE stores
          SET
            name = $1,
            address = $2,
            phone_number = $3,
            whatsapp_id = $4,
            logo = $5,
            updated_at = NOW()
          WHERE id = $6
          RETURNING *
          `, [name, address, phone_number, whatsapp_id, newLogo, store_id]);

    if (!store) throw new ServerError('NOT_FOUND', 'Store not found');

    await db.query(`
        UPDATE parties
        SET
          name = $1,
          phone_number = $2,
          address = $3
        WHERE associated_store_id = $4 and type = 'store'
      `, [name, phone_number, address, store_id]);

    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

  fileStorage.handleOldFileDelete(existingStore.logo, logo);

  res.status(204).end();

};
