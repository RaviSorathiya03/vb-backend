const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');
const TransactionService = require('@/components/transaction/transaction.service');

// Update Transaction Status

exports.validationSchema = {
    params: Joi.object({
        transaction_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        status: Joi.string().valid('out_for_delivery', 'delivered', 'cancelled').required(),
    }),
};

exports.controller = async (req, res, next) => {
    const { transaction_id } = req.params;
    const { status } = req.body;

    const db = await Database.getConnection();

    try {
        const transaction = await db.queryOne('SELECT * FROM transactions WHERE id = $1', [transaction_id]);
        if (!transaction) throw new ServerError('NOT_FOUND', 'Transaction not found');

        req.user.permissionCheck(transaction.store_id, 'transaction.update');

        // Validate status transitions
        if (['pending', 'reject'].includes(transaction.status)) {
            throw new ServerError('ERROR', 'Cannot change status of a pending or rejected transaction. Accept it first.');
        }
        if (transaction.status === 'delivered') {
            throw new ServerError('ERROR', 'Cannot change status of a delivered transaction.');
        }
        if (transaction.status === 'cancelled') {
            throw new ServerError('ERROR', 'Cannot change status of a cancelled transaction.');
        }
        // If sale_bill is generated, cannot cancel
        if (transaction.sale_bill && status === 'cancelled') {
            throw new ServerError('ERROR', 'Cannot cancel a transaction with a generated sale bill.');
        }

        try {
            await db.query('BEGIN');

            // If cancelling, revert inventory changes
            if (status === 'cancelled') {
                const { type } = transaction;
                if (['sale', 'purchase_return', 'stock_send'].includes(type)) {
                    if (['accept', 'out_for_delivery'].includes(transaction.status)) {
                        // Add stock back
                        await db.query(`
                            WITH aggregated_items AS (
                                SELECT product_id, SUM(quantity) as total_quantity
                                FROM transaction_items
                                WHERE transaction_id = $1
                                GROUP BY product_id
                            )
                            INSERT INTO inventories (store_id, product_id, stock)
                            SELECT t.store_id, ai.product_id, ai.total_quantity
                            FROM aggregated_items ai
                            JOIN transactions t ON t.id = $1
                            ON CONFLICT (store_id, product_id) DO UPDATE
                            SET stock = inventories.stock + EXCLUDED.stock
                        `, [transaction_id]);

                        // Unbook if it was booked (accept or out_for_delivery for sales)
                        if (type === 'sale') {
                            await db.query(`
                                WITH aggregated_items AS (
                                    SELECT product_id, SUM(quantity) as total_quantity
                                    FROM transaction_items
                                    WHERE transaction_id = $1
                                    GROUP BY product_id
                                )
                                UPDATE inventories i
                                SET booked = i.booked - ai.total_quantity
                                FROM aggregated_items ai
                                WHERE
                                    i.store_id = (SELECT store_id FROM transactions WHERE id = $1) AND
                                    i.product_id = ai.product_id
                            `, [transaction_id]);
                        }
                    }
                }
            }

            // If moving from accept to out_for_delivery or delivered, unbook inventory (for sales)
            if (transaction.type === 'sale' && transaction.status === 'accept' && (status === 'out_for_delivery')) {
                // Keep booked - no change needed, still booked
            }

            if (transaction.type === 'sale' && ['accept', 'out_for_delivery'].includes(transaction.status) && status === 'delivered') {
                // Unbook on delivery
                await db.query(`
                    WITH aggregated_items AS (
                        SELECT product_id, SUM(quantity) as total_quantity
                        FROM transaction_items
                        WHERE transaction_id = $1
                        GROUP BY product_id
                    )
                    UPDATE inventories i
                    SET booked = i.booked - ai.total_quantity
                    FROM aggregated_items ai
                    WHERE
                        i.store_id = (SELECT store_id FROM transactions WHERE id = $1) AND
                        i.product_id = ai.product_id
                `, [transaction_id]);
            }

            await db.query('UPDATE transactions SET status = $1, updated_at = NOW() WHERE id = $2', [status, transaction_id]);

            await db.query('COMMIT');

            res.status(200).json({ message: `Transaction status updated to ${status}` });
        } catch (error) {
            await db.query('ROLLBACK');
            throw error;
        }
    } catch (error) {
        next(error);
    } finally {
        db.release();
    }
};
