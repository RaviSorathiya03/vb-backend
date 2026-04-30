const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    product_conversion_id: Schema.uuid().required(),
  }),
};

async function addInventoryForProductConversion(db, product_conversion_id) {

  const result = await db.query(`
      insert into inventories (store_id, product_id, stock)
      select
        pc.store_id,
        pci.product_id,
        (pci.quantity * pc.quantity) as stock
      from product_conversion_items pci
      left join product_conversions pc on pc.id = pci.product_conversion_id
      where pc.id = $1
      on conflict (store_id, product_id) do update set stock = inventories.stock + excluded.stock
    `, [product_conversion_id]);
  console.log(result);
}

async function removeInventoryForMainProductInProductConversion(db, product_conversion_id) {
  await db.query(`
      insert into inventories (store_id, product_id, stock)
      select
        pc.store_id,
        pc.product_id,
        0
      from product_conversions pc
      where pc.id = $1
      on conflict (store_id, product_id) do nothing
    `, [product_conversion_id]);

  const result = await db.query(`
      update inventories i
      set stock = i.stock - pc.quantity
      from product_conversions pc
      where pc.id = $1
        and i.store_id = pc.store_id
        and i.product_id = pc.product_id
  `, [product_conversion_id]);

  console.log(result);
}

exports.controller = async (req, res, next, db) => {
  const { product_conversion_id } = req.params;

  const existingProductConversion = await db.queryOne(`
    SELECT * FROM product_conversions WHERE id = $1
  `, [product_conversion_id]);

  if (!existingProductConversion) next(new ServerError('NOT_FOUND', 'Product conversion not found'));

  req.user.permissionCheck(existingProductConversion.store_id, 'productConversion.delete');

  try {

    await db.query('begin');

    await addInventoryForProductConversion(db, product_conversion_id);
    await removeInventoryForMainProductInProductConversion(db, product_conversion_id);

    await db.query('delete from product_conversion_items where product_conversion_id = $1', [product_conversion_id]);
    await db.query('delete from product_conversions where id = $1', [product_conversion_id]);

    await db.query('commit');

    res.status(204).send();

  } catch (error) {
    await db.query('rollback');
    throw error;
  }

};
