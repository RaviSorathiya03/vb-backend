const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const Database = require('@/service/database');

exports.validationSchema = {
  body: Joi.object({
    store_id: Schema.uuid().required(),
    product_schema_id: Schema.uuid().required(),
    quantity: Joi.number().min(1).required(),
    remark: Schema.remark().allow('', null),
  }),
};

async function removeInventoryForProductConversion(db, product_conversion_id) {
  await db.query(`
      insert into inventories (store_id, product_id, stock)
      select
        pc.store_id,
        pci.product_id,
        0
      from product_conversion_items pci
      left join product_conversions pc on pc.id = pci.product_conversion_id
      where pc.id = $1
      on conflict (store_id, product_id) do nothing
    `, [product_conversion_id]);

  await db.query(`
      update inventories i
      set stock = stock - (pci.quantity * pc.quantity)
      from product_conversion_items pci
      left join product_conversions pc on pc.id = pci.product_conversion_id
      where
        pc.id = $1
        and i.store_id = pc.store_id
        and i.product_id = pci.product_id
    `, [product_conversion_id]);
}

async function addInventoryForMainProductInProductConversion(db, product_conversion_id) {
  await db.query(`
    insert into inventories (store_id, product_id, stock, max_quantity)
    select
      pc.store_id,
      pc.product_id,
      pc.quantity,
      pc.quantity
    from product_conversions pc
    where pc.id = $1
    on conflict (store_id, product_id) do update 
    set stock = inventories.stock + excluded.stock,
        max_quantity = GREATEST(inventories.stock + excluded.stock, COALESCE(inventories.max_quantity, 0))
  `, [product_conversion_id]);
}

async function createNewArrivalForConversion(db, product_id, product_name, store_id) {
  const title = "New Arrival";
  const productIds = [product_id];

  const priorityOffsetsMinutes = {
    'a': { from: 0, upto: 2 },
    'b': { from: 2, upto: 4 },
    'c': { from: 4, upto: 6 }
  };

  const now = new Date();

  for (const [priority, offsets] of Object.entries(priorityOffsetsMinutes)) {
    const fromDate = new Date(now.getTime() + (offsets.from * 60 * 1000));
    const uptoDate = new Date(now.getTime() + (offsets.upto * 60 * 1000));

    await db.query(`
      INSERT INTO new_arrival(
        product_ids, title, priority_type, visible_from, visible_upto, transaction_id, store_id
      ) VALUES($1, $2, $3, $4, $5, $6, $7)
    `, [
      productIds,
      title,
      priority,
      fromDate,
      uptoDate,
      null,
      store_id
    ]);
  }
}

function inventoryCheck(dbProducts, products, pcQuantity) {

  dbProducts.forEach((dbProduct) => {
    const productToCheck = products.find((p) => p.id === dbProduct.id);
    if (!productToCheck) throw new ServerError('NOT_FOUND', 'Product not found');

    const totalQuantity = productToCheck.quantity * pcQuantity;

    if (totalQuantity > dbProduct.stock) {
      throw new ServerError(
        'ERROR',
        `Product '${dbProduct.name}' out of stock`,
        {
          message: `Product '${dbProduct.name}' out of stock. you requested total ${totalQuantity} but only ${dbProduct.stock} is available`,
          product: {
            id: dbProduct.id,
            name: dbProduct.name,
            stock: dbProduct.stock,
            requested_quantity: totalQuantity,
          },
        },
      );
    }

  });

}

exports.controller = async (req, res, next, db) => {
  const { store_id, product_schema_id, quantity, remark } = req.body;

  req.user.permissionCheck(store_id, 'productConversion.create');

  const schema = await db.queryOne(`
    SELECT
      ps.*,
      json_agg(
        json_build_object(
          'id', psi.product_id,
          'name', p.name,
          'quantity', psi.quantity,
          'remark', psi.remark
        )
      ) as items
    FROM
    product_schemas ps
    left join product_schema_items psi on psi.product_schema_id = ps.id
    left join products p on p.id = psi.product_id
    where ps.id = $1
    group by ps.id
    order by ps.id
  `, [product_schema_id]);

  if (!schema) next(new ServerError('NOT_FOUND', 'Product schema not found'));
  const uniqueProductIds = [...new Set(schema.items.map((item) => item.id))];

  try {

    await db.query('BEGIN');

    const productsWithStock = await db.queryAll(`
      SELECT
        p.*,
        COALESCE(i.stock, 0) AS stock
      FROM products p
      LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $1
      WHERE p.id = ANY($2)
    `, [store_id, uniqueProductIds]);

    if (productsWithStock.length !== uniqueProductIds.length) throw new ServerError('ERROR', 'Product not found');

    inventoryCheck(productsWithStock, schema.items, quantity);

    const conversion = await db.queryOne(`
        INSERT INTO product_conversions (
          store_id,
          product_schema_id,
          product_id,
          quantity,
          remark,
          additional_charges,
          created_by,
          updated_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
        RETURNING *
      `, [store_id, product_schema_id, schema.product_id, quantity, remark, schema.additional_charges, req.user.id]);

    const pm = Database.parameter();

    const valuesSuery = schema.items.map((item) => `(${pm.i(conversion.id)}, ${pm.i(item.id)}, ${pm.i(item.quantity)}, ${pm.i(item.remark)})`).join(',');

    await db.query(`
      INSERT INTO product_conversion_items (
        product_conversion_id,
        product_id,
        quantity,
        remark
      )
      VALUES ${valuesSuery}
    `, pm.values);

    await removeInventoryForProductConversion(db, conversion.id);
    await addInventoryForMainProductInProductConversion(db, conversion.id);
    await createNewArrivalForConversion(db, schema.product_id, schema.name, store_id);
    await db.query('COMMIT');

    res.status(200).json(conversion);

  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

};
