import { z } from "zod"
import { ROUTINE_TYPE_VALUES } from "../cronograma-constants"
import { parseTimeToMinutes } from "../utils/cronograma-formatters"

export const routineSchema = z
  .object({
    day_of_week: z.number().int().min(0).max(6),
    start_time: z.string().min(1, "Informe o horário inicial."),
    end_time: z.string().min(1, "Informe o horário final."),
    label: z.string().trim().min(1, "Informe o título da rotina."),
    type: z.enum(ROUTINE_TYPE_VALUES),
    subject: z.string().trim().min(1, "Informe a matéria."),
    target_questions: z
      .string()
      .trim()
      .min(1, "Informe a meta de questões.")
      .refine((value) => {
        const parsed = Number(value)
        return Number.isFinite(parsed) && parsed > 0 && Number.isInteger(parsed)
      }, "Meta de questões inválida."),
    is_optional: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const start = parseTimeToMinutes(data.start_time)
    const end = parseTimeToMinutes(data.end_time)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Horário final deve ser maior que o inicial.",
        path: ["end_time"],
      })
    }
  })
