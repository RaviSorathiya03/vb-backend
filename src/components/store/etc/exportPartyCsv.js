const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    party_type: Joi.string().valid('customer', 'supplier', 'store').required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { party_type } = req.customQuery;

  try {
    // Check user permissions for the store
    req.user.permissionCheck(store_id, 'party.read');

    // Query parties with the specified fields
    const parties = await db.queryAll(`
      SELECT
        name,
        phone_number,
        balance
      FROM parties
      WHERE store_id = $1 AND type = $2
      ORDER BY name ASC
    `, [store_id, party_type]);

    // Generate CSV content
    const csvHeaders = ['Name', 'Phone Number', 'Balance'];
    const csvRows = parties.map((party) => [
      party.name || '',
      party.phone_number || '',
      party.balance || 0,
    ]);

    // Create CSV content
    const csvContent = [
      csvHeaders.join(','),
      ...csvRows.map((row) => row.map((field) => `"${field}"`).join(',')),
    ].join('\n');

    // Set response headers for CSV download
    const filename = `parties_${party_type}_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-cache');

    res.status(200).send(csvContent);

  } catch (error) {
    next(error);
  }
};
