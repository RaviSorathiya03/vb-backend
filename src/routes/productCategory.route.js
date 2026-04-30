const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute, isRootUser } = require('@/middleware/auth');

const createProductCategory = require('@/components/product/category/createProductCategory');
const listProductCategories = require('@/components/product/category/listProductCategories');
const updateProductCategory = require('@/components/product/category/updateProductCategory');

const router = express.Router();

router.route('/')
  .get(listProductCategories.controller)
  .post(validate(createProductCategory.validationSchema), privateRoute, isRootUser, createProductCategory.controller);

router.route('/:category_id')
  .put(validate(updateProductCategory.validationSchema), privateRoute, isRootUser, updateProductCategory.controller);

module.exports = router;
