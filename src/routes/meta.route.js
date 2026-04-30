const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

const listAllStoreParties = require('@/components/meta/listAllStoreParties');

const router = express.Router();

router.route('/search-all-store-parties')
  .get(validate(listAllStoreParties.validationSchema), privateRoute, withDatabase(listAllStoreParties.controller));

module.exports = router;
