const Joi = require("joi");
const Schema = require("@/config/validationSchema");

// create new arrival

exports.validationSchema = {
    params: Joi.object({
        store_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        product_ids: Joi.array().items(Schema.uuid()).min(1).required(),
        priority_type: Joi.string().valid("a", "b", "c").required(),
        title: Joi.string().required(),
        body: Joi.string().allow("", null),
        visible_from: Joi.date().iso().required(),
        visible_upto: Joi.date().iso().min(Joi.ref("visible_from")).required(),
        transaction_id: Schema.uuid().allow(null).optional(),
    }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
    const { store_id } = req.params;
    const {
        product_ids,
        priority_type,
        title,
        body,
        visible_from,
        visible_upto,
        transaction_id,
    } = req.body;

    // Ensure this matches your actual permission naming convention
    req.user.permissionCheck(store_id, "new_arrival.create");

    const newArrival = await db.queryOne(
        `--sql
    INSERT INTO new_arrival
      (
        store_id, product_ids, priority_type, title, body,
        visible_from, visible_upto, transaction_id
      )
    VALUES
      (
        $1, $2, $3, $4, $5, $6, $7, $8
      )
    RETURNING *
  `,
        [
            store_id,
            product_ids,
            priority_type,
            title,
            body,
            visible_from,
            visible_upto,
            transaction_id || null,
        ]
    );

    res.status(200).json(newArrival);
};