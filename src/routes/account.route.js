const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const createAccountTransaction = require('@/components/accounts/createAccountTransaction');
const listAccountTransaction = require('@/components/accounts/listAccountTransaction');

const getAccount = require('@/components/accounts/getAccount');
const updateAccount = require('@/components/accounts/updateAccount');

const router = express.Router();

router.route('/:account_id')
  .get(validate(getAccount.validationSchema), privateRoute, getAccount.controller)
  .put(validate(updateAccount.validationSchema), privateRoute, updateAccount.controller);

router.route('/:account_id/transactions')
  .get(validate(listAccountTransaction.validationSchema), privateRoute, listAccountTransaction.controller)
  .post(validate(createAccountTransaction.validationSchema), privateRoute, createAccountTransaction.controller);

module.exports = router;
