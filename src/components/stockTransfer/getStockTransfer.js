const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const getTransactionDetail = require('@/components/transaction/getTransaction');

// list stock transfer

exports.validationSchema = {
  params: Joi.object({
    stock_transfer_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res) => {
  const { stock_transfer_id } = req.params;

  const db = await Database.getConnection();

  try {

    const stockTransfer = await db.queryOne(`
      SELECT

        st.id,
        st.serial_number,
        st.remark,
        st.status,
        st.meta,
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', rp->>'id',
              'code', p.code,
              'name', p.name,
              'quantity', (rp->>'quantity')::numeric,
              'purchase_price', COALESCE(p.purchase_price, 0),
              'stock', COALESCE(i.stock, 0)
            )
          )
          FROM unnest(st.requested_products) rp
          LEFT JOIN products p ON p.id = (rp->>'id')::uuid
          LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = st.sender_store_id
        ) AS requested_products,
        st.created_at,
        st.updated_at,
        st.sender_store_id,
        st.receiver_store_id,
        st.sale_transaction_id,
        st.purchase_transaction_id,

        json_build_object(
          'id', ss.id,
          'name', ss.name,
          'address', ss.address,
          'phone_number', ss.phone_number
        ) AS sender_store,

        json_build_object(
          'id', rs.id,
          'name', rs.name,
          'address', rs.address,
          'phone_number', rs.phone_number
        ) AS receiver_store,

        CASE WHEN st.sale_transaction_id IS NOT NULL THEN
          json_build_object(
            'id', s.id,
            'date', s.date,
            'total', s.total
          )
        ELSE NULL
        END AS sale_transaction,

        CASE WHEN st.purchase_transaction_id IS NOT NULL THEN
          json_build_object(
            'id', p.id,
            'date', p.date,
            'total', p.total
          )
        ELSE NULL
        END AS purchase_transaction,

        CASE WHEN st.created_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name,
            'phone_number', u.phone_number
          )
        END as created_by,

        CASE WHEN st.updated_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u2.id,
            'name', u2.name,
            'phone_number', u2.phone_number
          )
        END as updated_by


      FROM stock_transfers st
      LEFT JOIN stores ss ON ss.id = st.sender_store_id
      LEFT JOIN stores rs ON rs.id = st.receiver_store_id
      LEFT JOIN transactions s ON st.sale_transaction_id = s.id
      LEFT JOIN transactions p ON st.purchase_transaction_id = p.id
      LEFT JOIN users u ON st.created_by = u.id
      LEFT JOIN users u2 ON st.updated_by = u2.id
      WHERE st.id = $1
    `, [stock_transfer_id]);

    if (!stockTransfer) throw new ServerError('NOT_FOUND', 'Stock transfer not found');

    if (stockTransfer.sale_transaction) {
      stockTransfer.sale_transaction = await getTransactionDetail.getTransactionDetail(db, stockTransfer.sale_transaction.id);
    }

    if (
      !req.user.hasPermission(stockTransfer.sender_store_id, 'stockTransfer.read')
      && !req.user.hasPermission(stockTransfer.receiver_store_id, 'stockTransfer.read')
    ) throw new ServerError('FORBIDDEN', 'You are not authorized to access this stock transfer');

    res.status(200).json(stockTransfer);
  } finally {
    db.release();
  }

};
