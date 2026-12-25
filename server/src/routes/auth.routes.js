'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  registerLimiter,
  loginLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
} = require('../middleware/rateLimiters');
const controller = require('../controllers/auth.controller');

const router = express.Router();

router.post('/register', registerLimiter, controller.register);
router.post('/login', loginLimiter, controller.login);
router.get('/me', requireAuth, controller.me);
router.post('/logout', requireAuth, controller.logout);
router.post('/forgot-password', forgotPasswordLimiter, controller.forgotPassword);
router.post('/reset-password/:token', resetPasswordLimiter, controller.resetPassword);
router.post('/change-password', requireAuth, changePasswordLimiter, controller.changePassword);
router.patch('/profile', requireAuth, controller.updateProfile);

module.exports = router;
