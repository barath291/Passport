import { z } from "zod";
export const paperSchema = z.enum(["4X6", "A4"]);
export const layoutSchema = z.enum(["SIDE_BY_SIDE", "TOP_BOTTOM"]);
export const serviceSchema = z.enum(["AADHAAR", "PASSPORT"]);
export const actionSchema = z.enum(["JPEG", "PNG", "PDF", "SHARE", "PRINT"]);
export const settingsSchema = z.object({
  shopName: z.string().trim().min(1).max(100),
  shopPhone: z.string().trim().max(40).nullable(),
  defaultPaper: paperSchema,
  aadhaarLayout: layoutSchema,
  marginMm: z.number().min(0).max(20),
  gapMm: z.number().min(0).max(20),
  showCutLines: z.boolean(),
  whiteBackground: z.boolean(),
  rotateForPortraitFeed: z.boolean(),
  passportCopies: z.number().int().min(1).max(8),
  priceAadhaar: z.number().nonnegative().nullable(),
  pricePassport: z.number().nonnegative().nullable(),
  autoClearAfterExport: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;
export type Paper = z.infer<typeof paperSchema>;
export type Layout = z.infer<typeof layoutSchema>;
export type Service = z.infer<typeof serviceSchema>;
export type Action = z.infer<typeof actionSchema>;
export const defaults: Settings = {
  shopName: "Print Studio",
  shopPhone: null,
  defaultPaper: "4X6",
  aadhaarLayout: "SIDE_BY_SIDE",
  marginMm: 4,
  gapMm: 6,
  showCutLines: true,
  whiteBackground: true,
  rotateForPortraitFeed: false,
  passportCopies: 8,
  priceAadhaar: null,
  pricePassport: null,
  autoClearAfterExport: true,
};
export const jobInputSchema = z
  .object({
    service: serviceSchema,
    paper: paperSchema,
    layout: z.union([layoutSchema, z.literal("GRID")]),
    copies: z.number().int().positive(),
    action: actionSchema,
    amount: z.number().nonnegative().nullable().optional(),
    clientId: z.string().uuid(),
  })
  .strict();
export const jobSchema = jobInputSchema.extend({
  id: z.string(),
  createdAt: z.string().datetime(),
});
export type JobInput = z.infer<typeof jobInputSchema>;
export type Job = z.infer<typeof jobSchema>;
export const jobPageSchema = z.object({
  jobs: z.array(jobSchema),
  nextCursor: z.string().nullish(),
});
const counts = z.object({
  aadhaar: z.number(),
  passport: z.number(),
  revenue: z.number(),
});
export const summarySchema = z.object({
  days: z.array(counts.extend({ date: z.string() })),
  totals: counts.passthrough(),
});
export const ownerSchema = z.object({
  user: z.object({
    id: z.string(),
    username: z.string(),
    shopName: z.string(),
  }),
});
export const shareSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  expiresAt: z.string().datetime(),
});
export function localDate(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const mockMode = process.env.NEXT_PUBLIC_MOCK_API === "true";
