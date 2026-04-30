const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

const createProductSchema = require('@/components/product/schema/createProductSchema');
const listProductSchemas = require('@/components/product/schema/listProductSchemas');
const getProductSchema = require('@/components/product/schema/getProductSchema');
const updateProductSchema = require('@/components/product/schema/updateProductSchema');
const deleteProductSchema = require('@/components/product/schema/deleteProductSchema');

const router = express.Router();

router.route('/')
  .get(validate(listProductSchemas.validationSchema), privateRoute, withDatabase(listProductSchemas.controller))
  .post(validate(createProductSchema.validationSchema), privateRoute, withDatabase(createProductSchema.controller));

router.route('/:product_schema_id')
  .get(validate(getProductSchema.validationSchema), privateRoute, withDatabase(getProductSchema.controller))
  .put(validate(updateProductSchema.validationSchema), privateRoute, withDatabase(updateProductSchema.controller))
  .delete(validate(deleteProductSchema.validationSchema), privateRoute, withDatabase(deleteProductSchema.controller));

module.exports = router;
