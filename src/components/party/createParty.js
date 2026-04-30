const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
// Create Customer

exports.validationSchema = {
  params: Joi.object({
    store_id: Joi.string().uuid().required(),
  }),
  body: Joi.object({
    type: Joi.string().valid('customer', 'supplier').default('customer').required(),
    name: Joi.string().min(2).max(100).required(),
    phone_number: Schema.phoneNumber().required(),
    address: Joi.string().max(1000).allow(''),
    opening_balance: Joi.number().default(0),
    discount: Joi.number().min(0).max(100).default(0),
    priority_type: Joi.string().valid('a', 'b', 'c').default('a'),
    due_limit: Joi.number().min(0).default(0),
    due_days: Joi.number().min(0).default(0),
    password: Joi.string().allow('').optional(),
    numbers: Joi.array().items(Joi.object({
      number: Schema.phoneNumber().required(),
      name: Joi.string().allow('').optional(),
      password: Joi.string().allow('').optional()
    })).default([]),
  }),
};

exports.controller = async (req, res, next) => {
  const data = req.body;
  const { store_id } = req.params;

  req.user.permissionCheck(store_id, 'party.create');

  const db = await Database.getConnection();

  try {
    // 1. Check if the primary phone_number is already used as a primary number
    const existingParty = await db.queryOne(`
      SELECT id FROM parties WHERE store_id = $1 AND phone_number = $2
    `, [store_id, data.phone_number]);

    if (existingParty) throw new ServerError('ALREADY_EXISTS', 'A party already exists with this phone number as their primary contact.');

    // 2. Check if the primary phone_number is already used as a secondary number
    const existingAsSecondary = await db.queryOne(`
      SELECT party_id FROM party_numbers WHERE store_id = $1 AND number = $2
    `, [store_id, data.phone_number]);

    if (existingAsSecondary) throw new ServerError('ALREADY_EXISTS', 'This phone number is already registered as a secondary contact for another party.');

    if (data.numbers && data.numbers.length > 0) {
      const secondaryNumbers = data.numbers.map((n) => n.number);

      // 3. Check if any secondary number is the same as the primary number
      if (secondaryNumbers.includes(data.phone_number)) {
        throw new ServerError('INVALID_INPUT', 'A secondary number cannot be the same as the primary phone number.');
      }

      // 4. Check if any secondary number is already used as a primary number
      const existingPrimary = await db.queryAll(`
        SELECT phone_number FROM parties WHERE store_id = $1 AND phone_number = ANY($2)
      `, [store_id, secondaryNumbers]);

      if (existingPrimary.length > 0) {
        throw new ServerError('ALREADY_EXISTS', `Numbers ${existingPrimary.map((p) => p.phone_number).join(', ')} are already registered as primary numbers for other parties.`);
      }

      // 5. Check if any secondary number is already used as a secondary number elsewhere
      const existingSecondary = await db.queryAll(`
        SELECT number FROM party_numbers WHERE store_id = $1 AND number = ANY($2)
      `, [store_id, secondaryNumbers]);

      if (existingSecondary.length > 0) {
        throw new ServerError('ALREADY_EXISTS', `Numbers ${existingSecondary.map((p) => p.number).join(', ')} are already registered as secondary numbers for other parties.`);
      }
    }

    await db.query('BEGIN');

    const newParty = await db.namedQueryOne(`
          INSERT INTO parties
            (
              store_id, type, name, phone_number, address, discount, opening_balance,
              balance, created_by, updated_by, priority_type, due_limit, due_days, password, app_allow
            )
          VALUES (
            $store_id, $type, $name, $phone_number, $address, $discount, $opening_balance,
            $balance, $created_by, $updated_by, $priority_type, $due_limit, $due_days, $password, $app_allow)
          RETURNING *
        `, {
      ...data,
      store_id,
      balance: data.opening_balance,
      created_by: req.user.id,
      updated_by: req.user.id,
      due_limit: data.due_limit || 0,
      due_days: data.due_days || 0,
      password: data.password || null,
      app_allow: data.app_allow ?? true
    });

    if (data.numbers && data.numbers.length > 0) {
      const numbersValues = data.numbers.map((n) => `('${newParty.id}', '${store_id}', '${n.number}', '${n.name || ''}', '${n.password || ''}')`).join(',');
      await db.query(`
        INSERT INTO party_numbers (party_id, store_id, number, name, password)
        VALUES ${numbersValues}
      `);
    }

    await db.query('COMMIT');

    res.status(200).json(newParty);

  } catch (error) {
    await db.query('ROLLBACK');
    next(error);
  } finally {
    db.release();
  }
};
