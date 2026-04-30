const Joi = require("joi");
const Schema = require("@/config/validationSchema");

// Quick arrival - creates entries for all 3 priorities (a, b, c)
// Same behavior as during purchase transactions

exports.validationSchema = {
    params: Joi.object({
        store_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        product_ids: Joi.array().items(Schema.uuid()).min(1).required(),
    }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
    const { store_id } = req.params;
    const { product_ids } = req.body;

    req.user.permissionCheck(store_id, "new_arrival.create");

    const title = "New Arrival";

    // Same priority offsets as used during purchase transactions
    const priorityOffsetsMinutes = {
        'a': { from: 0, upto: 2 },
        'b': { from: 2, upto: 4 },
        'c': { from: 4, upto: 6 },
    };

    const now = new Date();
    const results = [];

    for (const [priority, offsets] of Object.entries(priorityOffsetsMinutes)) {
        const fromDate = new Date(now.getTime() + (offsets.from * 60 * 1000));
        const uptoDate = new Date(now.getTime() + (offsets.upto * 60 * 1000));

        const newArrival = await db.queryOne(`
            INSERT INTO new_arrival(
                product_ids, title, priority_type, visible_from, visible_upto, store_id
            ) VALUES($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [
            product_ids, title, priority, fromDate, uptoDate, store_id
        ]);

        results.push(newArrival);
    }

    res.status(200).json(results);
};
