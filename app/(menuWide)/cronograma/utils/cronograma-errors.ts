import { z } from "zod"
import { ApiError } from "@/lib/http"

export const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) {
    if (error.code === "VALIDATION_ERROR") return "Confira os campos e tente novamente."
    return error.message || fallback
  }
  if (error instanceof Error) {
    if (error.message.toLowerCase().includes("failed to fetch")) {
      return "Não foi possível conectar ao servidor."
    }
    return error.message || fallback
  }
  return fallback
}

export const mapZodErrors = (issues: z.ZodIssue[]) => {
  const errors: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path[0]
    if (typeof key === "string" && !errors[key]) {
      errors[key] = issue.message
    }
  }
  return errors
}
