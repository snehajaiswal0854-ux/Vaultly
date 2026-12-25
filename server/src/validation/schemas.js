'use strict';

const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Choose a valid item.');

const email = z
  .string({ required_error: 'Email is required.', invalid_type_error: 'Enter a valid email address.' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .email('Enter a valid email address.');

const password = z
  .string({ required_error: 'Password is required.', invalid_type_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password cannot be longer than 72 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

const name = z
  .string({ required_error: 'Name is required.', invalid_type_error: 'Name is required.' })
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(60, 'Name cannot be longer than 60 characters.');

const sharePassword = z
  .union([z.string().max(72, 'Share passwords cannot be longer than 72 characters.'), z.null()])
  .optional()
  .superRefine((value, ctx) => {
    if (typeof value === 'string' && value.length > 0 && value.length < 6) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Share passwords must be at least 6 characters.' });
    }
  });

const optionalEmail = z
  .union([z.literal(''), email])
  .optional()
  .transform((value) => (value ? value : undefined));

const registerSchema = z.object({
  name,
  email,
  password,
});

const loginSchema = z.object({
  email,
  password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.').max(200, 'Password is too long.'),
});

const forgotPasswordSchema = z.object({ email });

const resetPasswordSchema = z.object({ password });

const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Current password is required.' }).min(1, 'Current password is required.').max(200),
  newPassword: password,
});

const updateProfileSchema = z.object({ name });

const renameFileSchema = z.object({
  name: z
    .string({ required_error: 'File name is required.' })
    .trim()
    .min(1, 'File name is required.')
    .max(200, 'File name cannot be longer than 200 characters.'),
});

const listFilesQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search is too long.').optional().default(''),
  type: z.enum(['all', 'pdf', 'doc', 'sheet', 'slides', 'image', 'archive', 'text', 'video', 'audio']).optional().default('all'),
  sort: z.enum(['createdAt', 'name', 'size']).optional().default('createdAt'),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

const shareExpiry = {
  expiresIn: z.enum(['1d', '7d', '30d', 'never', 'custom'], {
    errorMap: () => ({ message: 'Choose a valid link expiry option.' }),
  }),
  expiresAt: z.string().optional().nullable(),
};

const createShareSchema = z.object({
  fileId: objectId,
  expiresIn: shareExpiry.expiresIn.optional().default('7d'),
  expiresAt: shareExpiry.expiresAt,
  password: sharePassword,
  recipientEmail: optionalEmail,
  message: z.string().trim().max(500, 'Message cannot be longer than 500 characters.').optional().or(z.literal('')),
});

const updateShareSchema = z.object({
  expiresIn: shareExpiry.expiresIn.optional(),
  expiresAt: shareExpiry.expiresAt,
  password: sharePassword,
});

const sendShareSchema = z.object({
  email: email,
  message: z.string().trim().max(500, 'Message cannot be longer than 500 characters.').optional().or(z.literal('')),
});

const shareMetaSchema = z.object({
  password: z.string().max(200, 'Password is too long.').optional(),
});

const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(30),
});

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
  renameFileSchema,
  listFilesQuerySchema,
  createShareSchema,
  updateShareSchema,
  sendShareSchema,
  shareMetaSchema,
  activityQuerySchema,
};
