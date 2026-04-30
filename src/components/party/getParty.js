const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

// Get Party

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { party_id } = req.params;

  const db = await Database.getConnection();

  try {
    const party = await db.queryOne(`
      SELECT *
      FROM parties
      WHERE id = $1
    `, [party_id]);

    if (!party) throw new ServerError('NOT_FOUND', 'Party not found.');

    const numbers = await db.queryAll(`
      SELECT * FROM party_numbers WHERE party_id = $1
    `, [party_id]);

    party.numbers = numbers;

    req.user.permissionCheck(party.store_id, 'party.read');

    res.status(200).json(party);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
