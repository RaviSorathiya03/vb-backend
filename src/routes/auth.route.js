const express = require('express');
const { validateToken, privateRoute } = require('@/middleware/auth');
const { validate } = require('@/utils/validationHelper');

const logInUser = require('@/components/auth/loginUser');
const lotOutUser = require('@/components/auth/logoutUser');
const sessionLogOut = require('@/components/auth/sessionLogOut');
const verifyLogin = require('@/components/auth/verifyLogin');
const getPermissions = require('@/components/auth/getPermissions');

const router = express.Router();

router.route('/login').post(validate(logInUser.validationSchema), logInUser.controller);

router.route('/logout').delete(validateToken, privateRoute, lotOutUser.controller);

router.route('/permissions').get(validateToken, privateRoute, getPermissions.controller);

router.route('/verify-login').post(validate(verifyLogin.validationSchema), verifyLogin.controller);

router.route('/sessions/:session_id').delete(validate(sessionLogOut.validationSchema), sessionLogOut.controller);

module.exports = router;
