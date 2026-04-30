const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
// delete reminder

exports.validationSchema = {
  params: Joi.object({
    reminder_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { reminder_id } = req.params;

  const db = await Database.getConnection();

  try {
    const reminder = await db.queryOne('SELECT id, store_id FROM reminders WHERE id = $1', [reminder_id]);

    if (!reminder) throw new ServerError('NOT_FOUND', 'Reminder not found');

    req.user.permissionCheck(reminder.store_id, 'reminder.delete');

    await db.queryOne('DELETE FROM reminders WHERE id = $1', [reminder_id]);

    res.status(204).send();
  } finally {
    db.release();
  }
};
