import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok")
});

export type HealthResponseSchema = z.infer<typeof healthResponseSchema>;
