const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const FileStorage = require('@/service/fileStorage');

// Delete Product Image

exports.validationSchema = {
  params: Joi.object({
    image: Schema.fileName().required(),
    product_id: Schema.uuid().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { image, product_id } = req.params;

  const result = await db.query(`
    DELETE FROM product_images WHERE image = $1 AND product_id = $2 RETURNING *
  `, [image, product_id]);

  FileStorage.handleOldFileDelete(result.image);

  res.status(204).end();
};
