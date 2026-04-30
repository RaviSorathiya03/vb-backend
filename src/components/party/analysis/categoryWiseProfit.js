const Joi = require("joi");
const Schema = require("@/config/validationSchema");
const Database = require("@/service/database");

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    from: Joi.date().iso(),
    to: Joi.date().iso(),
  }),
};

exports.controller = async (req, res, next) => {
  const { party_id } = req.params;
  const { from, to } = req.query;
  const db = await Database.getConnection();
  let where = "";
  const pm = Database.parameter();

  try {
    if (from) where += ` AND t.date >= ${pm.i(from.toISOString())}`;

    if (to) where += ` AND t.date <= ${pm.i(to.toISOString())}`;

    const categoryWiseProfit = await db.queryAll(
      `
        select
        pc.id,
        pc.name,
        sum(((ti.price * (1 - (t.discount/100.0))) - p.purchase_price ) * ti.quantity) AS profit
        from transactions t
        join transaction_items ti
        on t.id  = ti.transaction_id
        join products p
        on p.id = ti.product_id
        join product_categories pc
        on pc.id= p.category_id
        where t.party_id = $1 ${where}
        group by pc.id , pc.name;
      `,
      [party_id]
    );

    res.status(200).json(categoryWiseProfit);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
