import { z } from 'zod';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AVATAR_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export const passwordRuleSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be 128 characters or fewer')
  .regex(/[a-zA-Z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');

export const signupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Enter your name (at least 2 characters)')
    .max(120, 'Name must be 120 characters or fewer'),
  email: z.string().trim().email('Enter a valid email address'),
  password: passwordRuleSchema,
});

export const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter your verified email address'),
  password: z.string().min(1, 'Enter your password'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    password: passwordRuleSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters')
    .max(120, 'Display name must be 120 characters or fewer'),
  upiId: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(val),
      'Enter a valid UPI ID such as name@okaxis'
    ),
});

function validateImageFile(file: File, label: 'Avatar' | 'Receipt'): string | null {
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  if (!ALLOWED_AVATAR_EXTENSIONS.has(ext)) {
    return 'Choose a JPG, PNG, or WebP image.';
  }
  if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type.toLowerCase())) {
    return 'Unsupported file type. Upload a JPG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return `${label} image must be 5 MB or smaller.`;
  }
  return null;
}

export function validateAvatarFile(file: File): string | null {
  return validateImageFile(file, 'Avatar');
}

export function validateReceiptFile(file: File): string | null {
  return validateImageFile(file, 'Receipt');
}

export const groupTypeSchema = z.enum(['room', 'trip', 'mess', 'club', 'other']);

export const groupFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Group name must be at least 2 characters')
    .max(120, 'Group name must be 120 characters or fewer'),
  groupType: groupTypeSchema,
  simplifyDebts: z.boolean(),
});

export const renameGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Group name must be at least 2 characters')
    .max(120, 'Group name must be 120 characters or fewer'),
});

export const emailInviteSchema = z.object({
  email: z.string().trim().email('Enter a valid SplitIt member email'),
});

export const joinCodeSchema = z.object({
  codeInput: z
    .string()
    .trim()
    .min(4, 'Enter an invite code or paste a /join link')
    .max(256, 'Invite input is too long'),
});

export function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  const joinMatch = /\/join\/([A-Za-z0-9-]{4,32})\/?(?:[?#].*)?$/i.exec(trimmed);
  const candidate = joinMatch?.[1] ?? trimmed;
  return candidate.toUpperCase();
}

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a comment before posting')
    .max(1000, 'Comment must be 1,000 characters or fewer'),
});

export type SignupFormValues = z.infer<typeof signupSchema>;
export type OtpFormValues = z.infer<typeof otpSchema>;
export type LoginFormValues = z.infer<typeof loginSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
export type ProfileFormValues = z.infer<typeof profileSchema>;
export type GroupFormValues = z.infer<typeof groupFormSchema>;
export type RenameGroupValues = z.infer<typeof renameGroupSchema>;
export type EmailInviteValues = z.infer<typeof emailInviteSchema>;
export type JoinCodeValues = z.infer<typeof joinCodeSchema>;
export type CommentFormValues = z.infer<typeof commentSchema>;
