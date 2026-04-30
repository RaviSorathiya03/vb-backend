const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const createProductCategory = require('@/components/product/category/createProductCategory');

// Update Product Category
exports.validationSchema = {
  params: Joi.object({
    category_id: Joi.string().uuid().required(),
  }),

  body: createProductCategory.validationSchema.body,
};

exports.controller = async (req, res, next) => {
  const { category_id } = req.params;
  const { name, description } = req.body;

  const db = await Database.getConnection();

  try {

    const category = await db.namedQueryOne(`
        UPDATE product_categories
        SET
          name = $name,
          description = $description
        WHERE id = $category_id
        RETURNING id;
      `, { category_id, name, description });

    if (!category) throw new ServerError('NOT_FOUND', 'Product Category not found');

    res.status(204).send();
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
