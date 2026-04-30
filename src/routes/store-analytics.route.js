const express = require('express');
const withDatabase = require('@/utils/withDatabase');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const getStoreMeta = require('@/components/store/analytics/getStoreMeta');
const getStoreMonthlyMeta = require('@/components/store/analytics/getStoreMonthlyMeta');
const getTopProducts = require('@/components/store/analytics/getStoreTopProducts');
const getTopParties = require('@/components/store/analytics/getStoreTopParties');
const getMonthlyTopProducts = require('@/components/store/analytics/getStoreMonthlyTopProducts');
const getMonthlyTopParties = require('@/components/store/analytics/getStoreMonthlyTopParties');
const getCategorySales = require('@/components/store/analytics/getStoreCategorySales');

const router = express.Router({ mergeParams: true });

router.route('/meta').get(validate(getStoreMeta.validationSchema), privateRoute, withDatabase(getStoreMeta.controller));

router.route('/monthly-meta')
  .get(validate(getStoreMonthlyMeta.validationSchema), privateRoute, withDatabase(getStoreMonthlyMeta.controller));

router.route('/top-products')
  .get(validate(getTopProducts.validationSchema), privateRoute, withDatabase(getTopProducts.controller));

router.route('/top-parties')
  .get(validate(getTopParties.validationSchema), privateRoute, withDatabase(getTopParties.controller));

router.route('/monthly-top-products')
  .get(validate(getMonthlyTopProducts.validationSchema), privateRoute, withDatabase(getMonthlyTopProducts.controller));

router.route('/monthly-top-parties')
  .get(validate(getMonthlyTopParties.validationSchema), privateRoute, withDatabase(getMonthlyTopParties.controller));

router.route('/category-sales')
  .get(validate(getCategorySales.validationSchema), privateRoute, withDatabase(getCategorySales.controller));

module.exports = router;
