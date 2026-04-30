const express = require('express');
const withDb = require('@/utils/withDatabase');
const { validate } = require('@/utils/validationHelper');

const getMeta = require('@/components/analytics/getMeta');
const topProducts = require('@/components/analytics/topProducts');
const topMonthlyProducts = require('@/components/analytics/topMonthlyProducts');

const { privateRoute } = require('@/middleware/auth');

const router = express.Router();

router.route('/meta')
  .get(privateRoute, withDb(getMeta.controller));

router.route('/top-products')
  .get(privateRoute, withDb(topProducts.controller));

router.route('/top-monthly-products')
  .get(validate(topMonthlyProducts.validationSchema), privateRoute, withDb(topMonthlyProducts.controller));

module.exports = router;
