import { z } from "zod"

export const scannerFiltersSchema = z.object({
  search: z.string().trim().default(""),
  contestId: z.string().trim().min(1).nullable().default(null),
})

export type ScannerFiltersSchema = z.infer<typeof scannerFiltersSchema>
