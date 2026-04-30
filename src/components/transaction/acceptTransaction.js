const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const TransactionService = require('@/components/transaction/transaction.service');

// Accept Transaction

exports.validationSchema = {
    params: Joi.object({
        transaction_id: Schema.uuid().required(),
    }),
};

exports.controller = async (req, res, next) => {
    const { transaction_id } = req.params;

    const db = await Database.getConnection();

    try {
        const transaction = await db.queryOne('SELECT store_id FROM transactions WHERE id = $1', [transaction_id]);
        if (transaction) {
            req.user.permissionCheck(transaction.store_id, 'transaction.update');
        }

        try {
            await db.query('BEGIN');

            await TransactionService.acceptTransaction(db, transaction_id);

            await db.query('COMMIT');

            res.status(200).json({ message: 'Transaction accepted successfully' });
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
