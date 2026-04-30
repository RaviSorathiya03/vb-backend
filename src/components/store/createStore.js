const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Whatsapp = require('@/service/whatsapp');
const ServerError = require('@/utils/serverError');
const fileStorage = require('@/service/fileStorage');

// create store

exports.validationSchema = {
  body: Joi.object({
    name: Schema.name().required(),
    address: Schema.address().required(),
    phone_number: Schema.phoneNumber().required(),
    whatsapp_id: Schema.uuid().allow(null).optional(),
    logo: Schema.fileName().optional(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { name, address, phone_number, whatsapp_id, logo } = req.body;

  if (whatsapp_id && !Whatsapp.isValidWhatsappId(whatsapp_id)) throw new ServerError('INVALID_DATA', 'Invalid WhatsApp ID');

  const newLogo = fileStorage.handleNewFileSave(logo);

  try {

    await db.query('BEGIN');

    const store = await db.queryOne(`
          INSERT INTO stores (name, address, phone_number, whatsapp_id, logo)
          VALUES ($1, $2, $3, $4, $5)
          RETURNING *
          `, [name, address, phone_number, whatsapp_id, newLogo]);

    // create a party for this store in other stores
    await db.query(`
      INSERT INTO parties
        (
          store_id,
          name,
          phone_number,
          address,
          type,
          associated_store_id
        )
      SELECT
        id as store_id,
        $2 as name,
        $3 as phone_number,
        $4 as address,
        'store',
        $1 as associated_store_id
      FROM stores
      WHERE id != $1;
  `, [store.id, name, phone_number, address]);

    // create a party from other store in this new store
    await db.query(`
        INSERT INTO parties (
            store_id,
            type,
            name,
            phone_number,
            address,
            associated_store_id
        )
        SELECT
            $1 as store_id,
            'store',
            name,
            phone_number,
            address,
            id as associated_store_id
        FROM stores
        WHERE id != $1;
      `, [store.id]);

    await db.query('COMMIT');

    res.status(200).json(store);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

};
