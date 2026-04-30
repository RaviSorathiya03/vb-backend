const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute, isRootUser } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

const getAccountTransaction = require('@/components/accounts/getAccountTransaction');
const deleteAccountTransaction = require('@/components/accounts/deleteAccountTransaction');
const listPaymentTransaction = require('@/components/accounts/listPaymentTransaction');

const router = express.Router();

// TODO: new account transaction route
router.route('/')
  .get(validate(listPaymentTransaction.validationSchema), privateRoute, withDatabase(listPaymentTransaction.controller));

router.route('/:account_transaction_id')
  .get(validate(getAccountTransaction.validationSchema), privateRoute, getAccountTransaction.controller)
  .delete(validate(deleteAccountTransaction.validationSchema), privateRoute, isRootUser, withDatabase(deleteAccountTransaction.controller));

module.exports = router;
