const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

const listNotifications = require('@/components/notification/listNotifications');

const router = express.Router();

router.route('/')
    .get(validate(listNotifications.validationSchema), privateRoute, withDatabase(listNotifications.controller));

module.exports = router;
