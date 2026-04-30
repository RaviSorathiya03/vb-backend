const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// Set Product Priority (multiple select)

exports.validationSchema = {
    params: Joi.object({
        product_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        priority: Joi.array().items(Joi.string().valid('a', 'b', 'c')).min(1).required(),
    }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
    const { product_id } = req.params;
    const { priority } = req.body;

    req.user.generalPermissionCheck('product.update');

    const product = await db.namedQueryOne(`
        UPDATE products
        SET priority = $priority
        WHERE id = $product_id
        RETURNING id
      `, { product_id, priority });

    if (!product) throw new ServerError('NOT_FOUND', 'Product not found');

    res.status(200).json({ message: 'Product priority updated successfully' });
};
