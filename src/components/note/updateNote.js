const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const createNote = require('./createNote');
const ServerError = require('@/utils/serverError');

// update note

exports.validationSchema = {
  params: Joi.object({
    note_id: Schema.uuid().required(),
  }),
  body: createNote.validationSchema.body,
};

exports.controller = async (req, res, next) => {
  const { note_id } = req.params;
  const { title, content, party_id } = req.body;

  const db = await Database.getConnection();

  try {
    const note = await db.queryOne(`
      SELECT id, store_id FROM notes
      WHERE id = $1
    `, [note_id]);

    if (!note) throw new ServerError('NOT_FOUND', 'Note not found');

    req.user.permissionCheck(note.store_id, 'note.update');

    await db.queryOne(`
      UPDATE notes SET
        title = $2,
        content = $3,
        party_id = $4,
        updated_at = NOW(),
        updated_by = $5
      WHERE id = $1
      RETURNING id
    `, [note_id, title, content, party_id, req.user.id]);

    req.user.permissionCheck(note.store_id, 'note.update');

    res.status(204).end();
  } finally {
    db.release();
  }
};
