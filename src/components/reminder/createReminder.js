const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

// create reminder

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    title: Joi.string().min(2).max(255).required(),
    note: Joi.string().max(500).allow('').optional(),
    remind_at: Joi.date().optional(),
    party_id: Schema.uuid().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { title, note, remind_at, party_id } = req.body;
  const { store_id } = req.params;

  req.user.permissionCheck(store_id, 'reminder.create');

  const db = await Database.getConnection();

  try {
    const reminder = await db.queryOne(`
      INSERT INTO reminders
        (title, note, remind_at, party_id, store_id, created_by, updated_by)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [title, note, remind_at, party_id, store_id, req.user.id, req.user.id]);

    res.status(200).json(reminder);
  } finally {
    db.release();
  }
};
