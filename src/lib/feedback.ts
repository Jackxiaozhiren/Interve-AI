/**
 * The Beta feedback contract. One owner for the closed tag vocabulary and the
 * comment ceiling so the collector UI, the route validation and the SQL CHECK
 * constraint cannot drift apart.
 */
import { z } from "zod";

export const FRICTION_TAGS = [
  "语音延迟",
  "追问太浅",
  "题目不贴合",
  "评分不准",
  "体验很棒",
] as const;

export type FrictionTag = (typeof FRICTION_TAGS)[number];

export const MAX_FEEDBACK_COMMENT_CHARS = 300;

export const FeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  friction_tag: z.enum(FRICTION_TAGS),
  comment: z.string().max(MAX_FEEDBACK_COMMENT_CHARS).optional(),
});

export type FeedbackPayload = z.infer<typeof FeedbackSchema>;
