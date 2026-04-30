const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const updateReminder = require('@/components/reminder/updateReminder');
const deleteReminder = require('@/components/reminder/deleteReminder');

const router = express.Router();

router.route('/:reminder_id')
  .put(validate(updateReminder.validationSchema), privateRoute, updateReminder.controller)
  .delete(validate(deleteReminder.validationSchema), privateRoute, deleteReminder.controller);

module.exports = router;
