const Joi = require('joi');
const Database = require('@/service/database');

// Create Product Category

exports.validationSchema = {
  body: Joi.object({
    name: Joi.string().min(1).max(255).required(),
    description: Joi.string().max(500).allow(''),
  }),
};

exports.controller = async (req, res, next) => {
  const { name, description } = req.body;

  const db = await Database.getConnection();

  try {

    const category = await db.namedQueryOne(`
        INSERT INTO product_categories (name, description)
        VALUES ($name, $description)
        RETURNING *
      `, { name, description });

    res.status(200).json(category);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
