const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute, isRootUser } = require('@/middleware/auth');

const getBarcode = require('@/components/barcode/getBarcode');
const listBarcodes = require('@/components/barcode/listBarcodes');
const createBarcode = require('@/components/barcode/createBarcode');
const deleteBarcode = require('@/components/barcode/deleteBarcode');

const router = express.Router();

router.route('/')
  .get(validate(listBarcodes.validationSchema), privateRoute, listBarcodes.controller)
  .post(validate(createBarcode.validationSchema), privateRoute, createBarcode.controller);

router.route('/:code')
  .get(validate(getBarcode.validationSchema), privateRoute, getBarcode.controller)
  .delete(validate(deleteBarcode.validationSchema), privateRoute, isRootUser, deleteBarcode.controller);

module.exports = router;
