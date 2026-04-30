const express = require('express');
const { validateToken } = require('@/middleware/auth');
const uploadFile = require('@/middleware/multer/fileUpload');

const fileUpload = require('@/components/files/uploadFile');

const router = express.Router();

router.route('/uploads')
  .post(validateToken, uploadFile.single('file'), fileUpload.controller);

module.exports = router;
