const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// create note

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    party_id: Schema.uuid(),
    title: Joi.string().min(2).max(255).required(),
    content: Joi.string().max(5000).allow(''),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { title, content, party_id } = req.body;

  req.user.permissionCheck(store_id, 'note.create');

  const db = await Database.getConnection();

  try {
    const note = await db.queryOne(`
      INSERT INTO notes
        (title, content, party_id, store_id, created_by, updated_by)
      VALUES
        ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [title, content, party_id, store_id, req.user.id, req.user.id]);

    res.status(200).json(note);
  } finally {
    db.release();
  }
};
