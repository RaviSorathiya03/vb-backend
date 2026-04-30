const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list notes

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    party_id: Schema.uuid(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { party_id } = req.query;

  req.user.permissionCheck(store_id, 'note.read');

  const db = await Database.getConnection();

  try {
    const notes = await db.queryAll(`
      SELECT
        n.*,
        SUBSTRING(n.content, 1, 50) as content,
        CASE
          WHEN n.party_id IS NULL THEN NULL
          ELSE JSON_BUILD_OBJECT(
            'id', p.id,
            'name', p.name,
            'phone_number', p.phone_number
          )
        END as party
      FROM notes n
      LEFT JOIN parties p ON n.party_id = p.id
      WHERE n.store_id = $1 AND ($2::uuid IS NULL OR n.party_id = $2)
      ORDER BY n.created_at DESC
    `, [store_id, party_id]);

    if (notes[0]) req.user.permissionCheck(notes[0].store_id, 'note.read');

    res.status(200).json(notes);
  } finally {
    db.release();
  }
};
