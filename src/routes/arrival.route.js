const express = require('express');
const { validateToken, privateRoute } = require('@/middleware/auth');
const { validate } = require('@/utils/validationHelper');
const withDatabase = require('@/utils/withDatabase');

// create new arrival
const createArrival = require('@/components/arrival/createArrival');
const quickArrival = require('@/components/arrival/quickArrival');

const router = express.Router();

router.route('/:store_id')
    .post(validate(createArrival.validationSchema), privateRoute, withDatabase(createArrival.controller));

router.route('/quick/:store_id')
    .post(validate(quickArrival.validationSchema), privateRoute, withDatabase(quickArrival.controller));

module.exports = router;