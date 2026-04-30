const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const getTransaction = require('@/components/transaction/getTransaction');
const updateTransaction = require('@/components/transaction/updateTransaction');
const deleteTransaction = require('@/components/transaction/deleteTransaction');
const acceptTransaction = require('@/components/transaction/acceptTransaction');
const rejectTransaction = require('@/components/transaction/rejectTransaction');
const generateSaleBill = require('@/components/transaction/generateSaleBill');
const updateTransactionStatus = require('@/components/transaction/updateTransactionStatus');

const router = express.Router();

router.route('/:transaction_id')
  .get(validate(getTransaction.validationSchema), privateRoute, getTransaction.controller)
  .put(validate(updateTransaction.validationSchema), privateRoute, updateTransaction.controller)
  .delete(validate(deleteTransaction.validationSchema), privateRoute, deleteTransaction.controller);

router.post('/:transaction_id/generate-sale-bill', validate(generateSaleBill.validationSchema), privateRoute, generateSaleBill.controller);

module.exports = router;
