const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    inventory_transaction_id: Schema.uuid().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { inventory_transaction_id } = req.params;

  const existingTransaction = await db.queryOne(`
      select * from inventory_transactions it where it.id = $1
    `, [inventory_transaction_id]);

  if (!existingTransaction) throw new ServerError('NOT_FOUND', 'Inventory transaction not found');
  req.user.permissionCheck(existingTransaction.store_id, 'inventory.delete');

  try {

    await db.query('BEGIN');

    await db.query(`
      delete from inventory_transactions where id = $1
    `, [inventory_transaction_id]);

    const quantityToUpdate = existingTransaction.type === 'in' ? -existingTransaction.quantity : existingTransaction.quantity;

    await db.query(`
      update inventories
      set
        stock = stock + $1
      where store_id = $2 and product_id = $3
    `, [quantityToUpdate, existingTransaction.store_id, existingTransaction.product_id]);

    await db.query('COMMIT');

  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  }
};
