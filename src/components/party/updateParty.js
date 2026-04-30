const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

// Update Party

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Joi.string().min(2).max(100).required(),
    type: Joi.string().valid('customer', 'supplier', 'store').default('customer').required(),
    phone_number: Schema.phoneNumber().required(),
    address: Joi.string().max(1000).allow(''),
    discount: Joi.number().min(0).max(100).default(0),
    opening_balance: Joi.number().default(0),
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
  const { party_id } = req.params;
  const { name, type, phone_number, address, discount, opening_balance, priority_type, numbers, due_limit, due_days, password, app_allow } = req.body;

  const db = await Database.getConnection();

  try {
    const party = await db.queryOne('SELECT id, type, store_id, phone_number FROM parties WHERE id = $1', [party_id]);

    if (!party) throw new ServerError('NOT_FOUND', 'Party not found.');

    req.user.permissionCheck(party.store_id, 'party.update');

    // 1. Check if the new primary phone_number is used by another party
    const existingAsPrimary = await db.queryOne(`
      SELECT id FROM parties WHERE store_id = $1 AND phone_number = $2 AND id != $3
    `, [party.store_id, phone_number, party_id]);

    if (existingAsPrimary) throw new ServerError('ALREADY_EXISTS', 'Another party already exists with this phone number as their primary contact.');

    // 2. Check if the new primary phone_number is used as a secondary number by another party
    const existingAsSecondaryElsewhere = await db.queryOne(`
      SELECT party_id FROM party_numbers WHERE store_id = $1 AND number = $2 AND party_id != $3
    `, [party.store_id, phone_number, party_id]);

    if (existingAsSecondaryElsewhere) throw new ServerError('ALREADY_EXISTS', 'This phone number is already registered as a secondary contact for another party.');

    if (numbers && numbers.length > 0) {
      const secondaryNumbers = numbers.map((n) => n.number);

      // 3. Check if any secondary number is the same as the primary number
      if (secondaryNumbers.includes(phone_number)) {
        throw new ServerError('INVALID_INPUT', 'A secondary number cannot be the same as the primary phone number.');
      }

      // 4. Check if any secondary number is already used as a primary number elsewhere
      const existingPrimaryConflict = await db.queryAll(`
        SELECT phone_number FROM parties WHERE store_id = $1 AND phone_number = ANY($2) AND id != $3
      `, [party.store_id, secondaryNumbers, party_id]);

      if (existingPrimaryConflict.length > 0) {
        throw new ServerError('ALREADY_EXISTS', `Numbers ${existingPrimaryConflict.map((p) => p.phone_number).join(', ')} are already registered as primary numbers for other parties.`);
      }

      // 5. Check if any secondary number is already used as a secondary number elsewhere
      const existingSecondaryConflict = await db.queryAll(`
        SELECT number FROM party_numbers WHERE store_id = $1 AND number = ANY($2) AND party_id != $3
      `, [party.store_id, secondaryNumbers, party_id]);

      if (existingSecondaryConflict.length > 0) {
        throw new ServerError('ALREADY_EXISTS', `Numbers ${existingSecondaryConflict.map((p) => p.number).join(', ')} are already registered as secondary numbers for other parties.`);
      }
    }

    await db.query('BEGIN');

    if (party.type === 'store') {
      await db.namedQueryOne(`
        UPDATE parties SET
          balance = balance - opening_balance + $opening_balance,
          opening_balance = $opening_balance,
          updated_by = $updated_by,
          updated_at = NOW()
        WHERE id = $party_id
      `, { opening_balance, party_id, updated_by: req.user.id });
    } else {
      await db.namedQueryOne(`
        UPDATE parties SET
          name = $name,
          type = $type,
          phone_number = $phone_number,
          address = $address,
          discount = $discount,
          updated_by = $updated_by,
          balance = balance - opening_balance + $opening_balance,
          opening_balance = $opening_balance,
          priority_type = $priority_type,
          due_limit = $due_limit,
          due_days = $due_days,
          password = $password,
          updated_at = NOW()
        WHERE id = $party_id
      `, { name, type, phone_number, address, discount, party_id, updated_by: req.user.id, opening_balance, priority_type, due_limit, due_days, password: password || null });

      if (numbers) {
        await db.query(`DELETE FROM party_numbers WHERE party_id = $1`, [party_id]);

        if (numbers.length > 0) {
          const numbersValues = numbers.map((n) => `('${party_id}', '${party.store_id}', '${n.number}', '${n.name || ''}', '${n.password || ''}')`).join(',');
          await db.query(`
             INSERT INTO party_numbers (party_id, store_id, number, name, password)
             VALUES ${numbersValues}
           `);
        }
      }
    }

    await db.query('COMMIT');

    res.status(204).end();
  } catch (error) {
    await db.query('ROLLBACK');
    next(error);
  } finally {
    db.release();
  }
};
