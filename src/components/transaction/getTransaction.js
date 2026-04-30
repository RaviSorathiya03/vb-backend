const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get Transaction

exports.validationSchema = {
  params: Joi.object({
    transaction_id: Schema.uuid().required(),
  }),
};

exports.getTransactionDetail = async (db, transaction_id) => {
  const transaction = await db.queryOne(`
    SELECT
      t.*,

      json_build_object(
        'id', s.id,
        'name', s.name
      ) as store,

      json_build_object(
        'id', p.id,
        'name', p.name,
        'phone_number', p.phone_number,
        'address', p.address,
        'balance', p.balance
      ) as party,

      CASE WHEN t.created_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u.id,
          'name', u.name,
          'phone_number', u.phone_number
        )
      END as created_by,

      CASE WHEN t.updated_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u2.id,
          'name', u2.name,
          'phone_number', u2.phone_number
        )
      END as updated_by

    FROM transactions t
    LEFT JOIN stores s ON t.store_id = s.id
    LEFT JOIN parties p ON t.party_id = p.id
    LEFT JOIN users u ON t.created_by = u.id
    LEFT JOIN users u2 ON t.updated_by = u2.id
    WHERE t.id = $1
  `, [transaction_id]);
  if (!transaction) throw new ServerError('NOT_FOUND', 'Transaction not found');

  transaction.products = await db.queryAll(`
    SELECT
      ti.product_id as id,
      p.name,
      p.code,
      ti.price,
      ti.quantity,
      ti.discount,
      ti.total,
      ti.remark
    FROM transaction_items ti
    LEFT JOIN products p ON ti.product_id = p.id
    WHERE ti.transaction_id = $1
    order by p.code asc
  `, [transaction_id]);

  return transaction;
};

/**
 *
 * @param {AppRequest} req
 */
exports.controller = async (req, res, next) => {
  const { transaction_id } = req.params;

  const db = await Database.getConnection();

  try {

    const transaction = await this.getTransactionDetail(db, transaction_id);

    req.user.permissionCheck(transaction.store_id, 'transaction.read');

    res.send(transaction);
  } finally {
    db.release();
  }
};
