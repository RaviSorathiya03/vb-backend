const express = require('express');
const { validate } = require('@/utils/validationHelper');
const withDatabase = require('@/utils/withDatabase');
const { privateRoute } = require('@/middleware/auth');

const updateEmployee = require('@/components/employee/updateEmployee');
const getEmployee = require('@/components/employee/getEmployee');

const listEmployeeAttendance = require('@/components/employee/attendance/listEmployeeAttendance');
const createEmployeeAttendance = require('@/components/employee/attendance/createEmployeeAttendance');

const createMultipleEmployeeAttendance = require('@/components/employee/attendance/createMultipleEmployeeAttendance');
const listDailyAttendance = require('@/components/employee/attendance/listDailyAttendance');
const deleteEmployeeAttendance = require('@/components/employee/attendance/deleteEmployeeAttendance');
const listEmployeeTransaction = require('@/components/employee/listEmployeeTransaction');

const router = express.Router();

router.route('/multiple-attendance')
  .post(validate(createMultipleEmployeeAttendance.validationSchema), privateRoute, withDatabase(createMultipleEmployeeAttendance.controller));

router.route('/daily-attendance')
  .get(validate(listDailyAttendance.validationSchema), privateRoute, withDatabase(listDailyAttendance.controller));

router.route('/:employee_id')
  .put(validate(updateEmployee.validationSchema), privateRoute, withDatabase(updateEmployee.controller))
  .get(validate(getEmployee.validationSchema), privateRoute, withDatabase(getEmployee.controller));

router.route('/:employee_id/transactions')
  .get(validate(listEmployeeTransaction.validationSchema), privateRoute, withDatabase(listEmployeeTransaction.controller));

router.route('/:employee_id/attendance')
  .get(validate(listEmployeeAttendance.validationSchema), privateRoute, withDatabase(listEmployeeAttendance.controller))
  .post(validate(createEmployeeAttendance.validationSchema), privateRoute, withDatabase(createEmployeeAttendance.controller))
  .delete(validate(deleteEmployeeAttendance.validationSchema), privateRoute, withDatabase(deleteEmployeeAttendance.controller));

module.exports = router;
