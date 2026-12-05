import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
export const password = z.string().min(1, 'Enter your password').max(256);
export const code = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
