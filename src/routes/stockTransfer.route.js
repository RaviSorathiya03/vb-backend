const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const getStockTransfer = require('@/components/stockTransfer/getStockTransfer');
const updateStockTransfer = require('@/components/stockTransfer/updateStockTransfer');
const deleteStockTransfer = require('@/components/stockTransfer/deleteStockTransfer');

const updateStockTransferStatus = require('@/components/stockTransfer/updateStockTransferStatus');

const router = express.Router();

router.route('/:stock_transfer_id')
  .get(validate(getStockTransfer.validationSchema), privateRoute, getStockTransfer.controller)
  .put(validate(updateStockTransfer.validationSchema), privateRoute, updateStockTransfer.controller)
  .post(validate(updateStockTransferStatus.validationSchema), privateRoute, updateStockTransferStatus.controller)
  .delete(validate(deleteStockTransfer.validationSchema), privateRoute, deleteStockTransfer.controller);

module.exports = router;
