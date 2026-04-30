exports.updateProductPriceBasedOnSchema = async (db, product_schema_id) => {
  const items = await db.queryAll(`
    SELECT
      psi.product_id,
      psi.quantity,
      p.price,
      p.purchase_price
    FROM product_schema_items psi
    LEFT JOIN products p ON psi.product_id = p.id
    WHERE psi.product_schema_id = $1
  `, [product_schema_id]);

  const schema = await db.queryOne('select * from product_schemas where id = $1', [product_schema_id]);

  const sub_total = items.reduce((acc, item) => acc + item.purchase_price * item.quantity, 0);
  const additional_charges = schema.additional_charges.reduce((acc, charge) => acc + charge.amount, 0);
  const product_price = sub_total + additional_charges;

  await db.query('update products set purchase_price = $1 where id = $2', [product_price, schema.product_id]);
};
