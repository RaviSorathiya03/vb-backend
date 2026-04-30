const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const createInventoryTransaction = require('@/components/inventory/transactions/createInventoryTransaction');
const listInventoryTransactions = require('@/components/inventory/transactions/listInventoryTransactions');
const deleteInventoryTransaction = require('@/components/inventory/transactions/deleteInventoryTransaction');

const router = express.Router();

router.route('/')
  .get(validate(listInventoryTransactions.validationSchema), privateRoute, listInventoryTransactions.controller)
  .post(validate(createInventoryTransaction.validationSchema), privateRoute, createInventoryTransaction.controller);

router.route('/:inventory_transaction_id')
  .delete(validate(deleteInventoryTransaction.validationSchema), privateRoute, deleteInventoryTransaction.controller);

module.exports = router;
