type LogLevel = "info" | "warn" | "error" | "debug"

function formatMessage(level: LogLevel, message: string) {
  return `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`
}

export const logger = {
  info(message: string) {
    console.info(formatMessage("info", message))
  },
  warn(message: string) {
    console.warn(formatMessage("warn", message))
  },
  error(message: string) {
    console.error(formatMessage("error", message))
  },
  debug(message: string) {
    if (process.env.NODE_ENV !== "production") {
      console.debug(formatMessage("debug", message))
    }
  },
}