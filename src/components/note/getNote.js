const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get notes

exports.validationSchema = {
  params: Joi.object({
    note_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { note_id } = req.params;
  const db = await Database.getConnection();

  try {
    const note = await db.queryOne(`
      SELECT
        n.*,
        CASE
          WHEN n.party_id IS NULL THEN NULL
          ELSE JSON_BUILD_OBJECT(
            'id', p.id,
            'name', p.name
          )
        END as party
      FROM notes n
      LEFT JOIN parties p ON n.party_id = p.id
      WHERE n.id = $1
    `, [note_id]);

    if (!note) throw new ServerError('NOT_FOUND', 'Note not found');

    req.user.permissionCheck(note.store_id, 'note.read');

    res.status(200).json(note);
  } finally {
    db.release();
  }
};
