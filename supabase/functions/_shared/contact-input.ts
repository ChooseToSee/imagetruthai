import { z } from 'npm:zod@3.25.76'

export const contactInput = z.object({
  submissionId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  subject: z.string().trim().max(200).default(''),
  message: z.string().trim().min(1).max(2000),
})
export const feedbackInput = z.object({
  id: z.string().uuid(), name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  subject: z.enum(['Bug Report', 'Feedback']), message: z.string().trim().min(1).max(1000),
})
export const replyInput = z.object({
  submissionId: z.string().uuid(), replyId: z.string().uuid(),
  replyMessage: z.string().trim().min(1).max(10000),
})
