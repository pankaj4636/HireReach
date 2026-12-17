import { z } from "zod";
import { EMAIL_TYPES, TONES } from "./ai/email";

export const CampaignInput = z.object({
  name: z.string().trim().min(1).max(120),
  targetRole: z.string().trim().max(120).nullable().optional(),
  emailType: z.enum(Object.keys(EMAIL_TYPES) as [string, ...string[]]).optional(),
  tone: z.enum(Object.keys(TONES) as [string, ...string[]]).optional(),
  customInstructions: z.string().max(2000).nullable().optional(),
  attachResume: z.boolean().optional(),
  resumeId: z.string().nullable().optional(),
  followUpEnabled: z.boolean().optional(),
  followUpDays: z.array(z.number().int().min(1).max(60)).max(5).optional(),
  autoSendFollowUps: z.boolean().optional(),
  sendWindowStart: z.number().int().min(0).max(23).optional(),
  sendWindowEnd: z.number().int().min(1).max(24).optional(),
  skipWeekends: z.boolean().optional(),
  dailyLimit: z.number().int().min(1).max(200).optional(),
  startAt: z.coerce.date().nullable().optional(),
  contactIds: z.array(z.string()).max(1000).optional(),
});

