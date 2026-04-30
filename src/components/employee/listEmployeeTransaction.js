const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
// List Party Transactions

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
    type: Joi.string().valid('credit', 'debit').optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_id } = req.params;
  const { limit, offset, type, from, to } = req.customQuery;

  const employee = await db.queryOne('SELECT store_id FROM employees WHERE id = $1', [employee_id]);
  if (!employee) throw new ServerError('NOT_FOUND', 'Employee not found');

  req.user.permissionCheck(employee.store_id, 'employee.read');

  const pm = Database.parameter();
  pm.i(employee_id);

  let whereClause = 'TRUE ';
  if (type) whereClause += ` AND type = ${pm.i(type)}`;
  if (from) whereClause += ` AND date >= ${pm.i(from.toISOString())}`;
  if (to) whereClause += ` AND date <= ${pm.i(to.toISOString())}`;

  const transactions = await db.queryAll(`

      WITH
        employee_transactions_with_closing_balance AS (
          SELECT
            at.*,
            (SUM(
              CASE
                WHEN at.type = 'credit' THEN at.amount
                WHEN at.type = 'debit' THEN -at.amount
                ELSE 0
              END
            ) OVER (ORDER BY at.date ASC, at.id DESC)) as closing_balance
          FROM account_transactions at
          WHERE at.category = 'employee_payment' AND at.associated_employee_id = $1
          ORDER BY at.date DESC, at.id DESC
        )

      SELECT
        etwcb.*,

        CASE WHEN etwcb.created_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name,
            'phone_number', u.phone_number
          )
        END as created_by

      FROM employee_transactions_with_closing_balance etwcb
      LEFT JOIN users u ON u.id = etwcb.created_by
      WHERE ${whereClause}
      ORDER BY date DESC, id DESC
      LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
    `, pm.values);

  res.status(200).json(transactions);
};
