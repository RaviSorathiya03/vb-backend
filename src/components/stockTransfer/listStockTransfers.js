const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

// list stock transfer

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res) => {
  const { store_id } = req.params;

  req.user.hasPermission(store_id, 'stockTransfer.read');

  const db = await Database.getConnection();

  try {

    const stockTransfers = await db.queryAll(`
      SELECT

        st.id,
        st.serial_number,
        st.remark,
        st.status,
        st.created_at,
        st.updated_at,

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
      WHERE st.sender_store_id = $1 OR st.receiver_store_id = $1 order by serial_number desc
    `, [store_id]);

    res.status(200).json(stockTransfers);
  } finally {
    db.release();
  }

};
