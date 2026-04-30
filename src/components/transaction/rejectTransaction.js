const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const TransactionService = require('@/components/transaction/transaction.service');

// Reject Transaction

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

        await TransactionService.rejectTransaction(db, transaction_id);

        res.status(200).json({ message: 'Transaction rejected successfully' });
    } catch (error) {
        next(error);
    } finally {
        db.release();
    }
};
