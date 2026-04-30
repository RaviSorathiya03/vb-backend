const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const getOrder = require('@/components/order/getOrder');
const updateOrder = require('@/components/order/updateOrder');
const acceptOrder = require('@/components/order/acceptOrder');
const rejectOrder = require('@/components/order/rejectOrder');
const generateSaleBill = require('@/components/order/generateSaleBill');
const updateOrderStatus = require('@/components/order/updateOrderStatus');

const router = express.Router();

router.route('/:order_id')
  .get(validate(getOrder.validationSchema), privateRoute, getOrder.controller)
  .put(validate(updateOrder.validationSchema), privateRoute, updateOrder.controller);

router.post('/:order_id/accept', validate(acceptOrder.validationSchema), privateRoute, acceptOrder.controller);
router.post('/:order_id/reject', validate(rejectOrder.validationSchema), privateRoute, rejectOrder.controller);
router.post('/:order_id/generate-sale-bill', validate(generateSaleBill.validationSchema), privateRoute, generateSaleBill.controller);
router.put('/:order_id/status', validate(updateOrderStatus.validationSchema), privateRoute, updateOrderStatus.controller);

module.exports = router;
