'use strict';

const bcrypt = require('bcryptjs');
const config = require('../config/env');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/ApiError');
const { parse } = require('../utils/validate');
const { signAuthToken, generateResetToken, hashToken } = require('../utils/tokens');
const { logActivity } = require('../services/activity.service');
const { sendPasswordResetEmail } = require('../services/email.service');
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
} = require('../validation/schemas');

const hashPassword = (value) => bcrypt.hash(value, config.bcryptRounds);

// A fixed hash to compare against when the email is unknown, so response time does not reveal whether an account exists.
const dummyPasswordHash = bcrypt.hashSync('vaultly-timing-equaliser-not-a-password', config.bcryptRounds);

const register = asyncHandler(async (req, res) => {
  const data = parse(registerSchema, req.body);

  const existing = await User.exists({ email: data.email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists. Try signing in instead.', 'EMAIL_IN_USE');
  }

  const passwordHash = await hashPassword(data.password);
  let user;
  try {
    user = await User.create({ name: data.name, email: data.email, passwordHash });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists. Try signing in instead.', 'EMAIL_IN_USE');
    }
    throw error;
  }

  res.status(201).json({ token: signAuthToken(user), user: user.toPublic() });
});

const login = asyncHandler(async (req, res) => {
  const data = parse(loginSchema, req.body);
  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(data.password, user?.passwordHash || dummyPasswordHash);

  if (!user || !user.passwordHash || !passwordMatches) {
    throw new ApiError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }

  res.json({ token: signAuthToken(user), user: user.toPublic() });
});

const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toPublic() });
});

const logout = asyncHandler(async (req, res) => {
  // Bump tokenVersion so the JWT used for this request cannot be replayed.
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  res.status(204).end();
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = parse(forgotPasswordSchema, req.body);
  const message = 'If an account exists for that email, a password reset link is on its way.';

  const user = await User.findOne({ email });
  if (!user) {
    res.json({ message });
    return;
  }

  const resetToken = generateResetToken();
  user.resetPasswordTokenHash = hashToken(resetToken);
  user.resetPasswordExpires = new Date(Date.now() + config.passwordResetTtlMinutes * 60 * 1000);
  await user.save();

  const resetUrl = `${config.clientUrl}/reset-password/${resetToken}`;
  const result = await sendPasswordResetEmail({ user, resetUrl });

  const payload = { message };
  // In development only, return the link when no email was delivered so the flow can be tested.
  if (!config.isProduction && !result.delivered) {
    payload.devResetUrl = resetUrl;
  }
  res.json(payload);
});

const resetPassword = asyncHandler(async (req, res) => {
  const { password } = parse(resetPasswordSchema, req.body);
  const tokenHash = hashToken(req.params.token || '');
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select('+passwordHash');

  if (!user) {
    throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.', 'RESET_LINK_INVALID');
  }

  user.passwordHash = await hashPassword(password);
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logActivity({ owner: user._id, type: 'password_changed', message: 'You reset your account password.' });
  res.json({ message: 'Your password has been reset. You can sign in with your new password.' });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');

  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new ApiError(401, 'Your current password is not correct.', 'INVALID_CURRENT_PASSWORD');
  }
  if (await bcrypt.compare(newPassword, user.passwordHash)) {
    throw new ApiError(422, 'Choose a new password that is different from your current one.', 'PASSWORD_UNCHANGED');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  await logActivity({ owner: user._id, type: 'password_changed', message: 'You changed your account password.' });
  res.json({
    message: 'Your password has been changed.',
    token: signAuthToken(user),
    user: user.toPublic(),
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name } = parse(updateProfileSchema, req.body);
  const user = await User.findByIdAndUpdate(req.user._id, { $set: { name } }, { new: true, runValidators: true });
  res.json({ user: user.toPublic(), message: 'Your profile has been updated.' });
});

module.exports = {
  register,
  login,
  me,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  updateProfile,
};
