const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const FileStorage = require('@/service/fileStorage');

// Create Product

exports.validationSchema = {
  body: Joi.object({
    code: Schema.product.code().required(),
    category_id: Schema.uuid().required(),
    name: Schema.name().required(),
    purchase_price: Joi.number().min(0).required(),
    price: Joi.number().min(0).required(),
    description: Joi.string().max(1000).allow('').default(''),
    is_raw_product: Joi.boolean().default(false),
    image: Schema.fileName(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { code, name, purchase_price, category_id, price, description, is_raw_product, image } = req.body;

  req.user.generalPermissionCheck('product.create');

  const existingProductWithSameCode = await db.namedQueryOne(`
    select * from products where LOWER(code) = LOWER($code)
  `, { code });

  if (existingProductWithSameCode) throw new ServerError('ALREADY_EXISTS', 'Product with same code already exists');

  const newImage = FileStorage.handleNewFileSave(image);

  const newProduct = await db.namedQueryOne(`
        INSERT INTO products (code, name, purchase_price, price, description, category_id, is_raw_product)
        VALUES ($code ,$name, $purchase_price, $price, $description, $category_id, $is_raw_product)
        RETURNING *
      `, { code, name, purchase_price, price, description, category_id, is_raw_product });

  if (!is_raw_product) {
    const product_launch = await db.namedQueryOne(`
      INSERT INTO product_launches (product_id)
      VALUES ($product_id)
      RETURNING *
    `, { product_id: newProduct.id });

    // Staggered notifications (FOR TESTING): A = immediate, B = +2 mins, C = +4 mins
    const now = new Date();

    const prioritySchedule = [
      { type: 'a', delayMinutes: 0, durationMinutes: 2 },
      { type: 'b', delayMinutes: 2, durationMinutes: 2 },
      { type: 'c', delayMinutes: 4, durationMinutes: 2880 }, // 48 hours for C
    ];

    // Fetch all stores so each gets its own scoped notification
    const allStores = await db.queryAll(`SELECT id FROM stores`);

    for (const { type, delayMinutes, durationMinutes } of prioritySchedule) {
      const visibleFrom = new Date(now.getTime() + delayMinutes * 60 * 1000);
      const visibleUpto = new Date(visibleFrom.getTime() + durationMinutes * 60 * 1000);

      for (const store of allStores) {
        await db.namedQueryOne(`
          INSERT INTO notifications (product_launch_id, priority_type, title, body, visible_from, visible_upto, product_id, store_id)
          VALUES ($product_launch_id, $priority_type, $title, $body, $visible_from, $visible_upto, $product_id, $store_id)
          RETURNING *
        `, {
          product_launch_id: product_launch.id,
          priority_type: type,
          title: `New Product Launch: ${name}`,
          body: `Check out our new product - ${name}`,
          visible_from: visibleFrom,
          visible_upto: visibleUpto,
          product_id: newProduct.id,
          store_id: store.id,
        });
      }
    }
  }

  if (newImage) {
    await db.namedQuery(`
      INSERT INTO product_images (product_id, image)
      VALUES ($product_id, $image)
    `, { product_id: newProduct.id, image: newImage });
  }

  res.status(200).json(newProduct);
};
