import { z } from "zod"

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.string().optional(),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("Estudo"),
  NEXT_PUBLIC_NODE_API_URL: z.string().url().optional(),
  NEXT_PUBLIC_ENABLE_PLAN_MANAGEMENT_UI: z.string().optional(),
  NEXT_PUBLIC_TRIAL_ADS_ENABLED: z.string().optional(),
  NEXT_PUBLIC_PAYMENTS_ENABLED: z.string().optional(),
  NEXT_PUBLIC_SPLIT_QUESTION_BANKS: z.string().optional(),
  NEXT_PUBLIC_ADSENSE_CLIENT_ID: z.string().optional(),
  NEXT_PUBLIC_ADSENSE_SLOT_HOME: z.string().optional(),
  NEXT_PUBLIC_ADSENSE_SLOT_QUESTOES: z.string().optional(),
  NEXT_PUBLIC_ADSENSE_SLOT_PROGRESSO: z.string().optional(),
  NEXT_PUBLIC_TRIAL_ADS_NON_PERSONALIZED: z.string().optional(),
})

const rawEnv = {
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_NODE_API_URL: process.env.NEXT_PUBLIC_NODE_API_URL,
  NEXT_PUBLIC_ENABLE_PLAN_MANAGEMENT_UI: process.env.NEXT_PUBLIC_ENABLE_PLAN_MANAGEMENT_UI,
  NEXT_PUBLIC_TRIAL_ADS_ENABLED: process.env.NEXT_PUBLIC_TRIAL_ADS_ENABLED,
  NEXT_PUBLIC_PAYMENTS_ENABLED: process.env.NEXT_PUBLIC_PAYMENTS_ENABLED,
  NEXT_PUBLIC_SPLIT_QUESTION_BANKS: process.env.NEXT_PUBLIC_SPLIT_QUESTION_BANKS,
  NEXT_PUBLIC_ADSENSE_CLIENT_ID: process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID,
  NEXT_PUBLIC_ADSENSE_SLOT_HOME: process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME,
  NEXT_PUBLIC_ADSENSE_SLOT_QUESTOES: process.env.NEXT_PUBLIC_ADSENSE_SLOT_QUESTOES,
  NEXT_PUBLIC_ADSENSE_SLOT_PROGRESSO: process.env.NEXT_PUBLIC_ADSENSE_SLOT_PROGRESSO,
  NEXT_PUBLIC_TRIAL_ADS_NON_PERSONALIZED: process.env.NEXT_PUBLIC_TRIAL_ADS_NON_PERSONALIZED,
}

const parsed = envSchema.safeParse(rawEnv)

if (!parsed.success) {
  console.error("Invalid environment variables", parsed.error.flatten().fieldErrors)
  throw new Error("Invalid environment variables")
}

export const env = parsed.data
