const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const FileStorage = require('@/service/fileStorage');

// Add Product Image

exports.validationSchema = {
  params: Joi.object({
    product_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    image: Schema.fileName().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { product_id } = req.params;
  const { image } = req.body;

  req.user.generalPermissionCheck('product.create');

  const newImage = FileStorage.handleNewFileSave(image);

  const newProductImage = await db.namedQueryOne(`
    INSERT INTO product_images (product_id, image)
    VALUES ($product_id, $image)
    RETURNING *
  `, { product_id, image: newImage });

  res.status(200).json(newProductImage);
};
