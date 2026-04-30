const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

const createProductConversion = require('@/components/product/convert/createProductConversion');
const listProductConversions = require('@/components/product/convert/listProductConversions');
const getProductConversion = require('@/components/product/convert/getProductConversion');
const deleteProductConversion = require('@/components/product/convert/deleteProductConversion');

const router = express.Router();

router.route('/')
  .get(validate(listProductConversions.validationSchema), privateRoute, withDatabase(listProductConversions.controller))
  .post(validate(createProductConversion.validationSchema), privateRoute, withDatabase(createProductConversion.controller));

router.route('/:product_conversion_id')
  .get(validate(getProductConversion.validationSchema), privateRoute, withDatabase(getProductConversion.controller))
  .delete(validate(deleteProductConversion.validationSchema), privateRoute, withDatabase(deleteProductConversion.controller));

module.exports = router;
