const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute } = require('@/middleware/auth');

const getNote = require('@/components/note/getNote');
const updateNote = require('@/components/note/updateNote');
const deleteNote = require('@/components/note/deleteNote');

const router = express.Router();

router.route('/:note_id')
  .get(validate(getNote.validationSchema), privateRoute, getNote.controller)
  .put(validate(updateNote.validationSchema), privateRoute, updateNote.controller)
  .delete(validate(deleteNote.validationSchema), privateRoute, deleteNote.controller);

module.exports = router;
