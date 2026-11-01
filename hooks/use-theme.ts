"use client"

import { useCallback, useEffect, useState } from "react"
import {
  THEME_EVENT,
  THEME_STORAGE_KEY,
  type AppTheme,
  applyTheme,
  getStoredTheme,
  resolveTheme,
  setTheme as persistTheme,
} from "@/lib/theme"

export function useTheme() {
  const [theme, setThemeState] = useState<AppTheme>("light")
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    const syncTheme = () => {
      const nextTheme = resolveTheme()
      applyTheme(nextTheme)
      setThemeState(nextTheme)
      setIsReady(true)
    }

    syncTheme()

    const handleThemeEvent = () => {
      syncTheme()
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key !== THEME_STORAGE_KEY) return
      syncTheme()
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const handleMediaChange = () => {
      if (getStoredTheme()) return
      syncTheme()
    }

    window.addEventListener(THEME_EVENT, handleThemeEvent as EventListener)
    window.addEventListener("storage", handleStorage)
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", handleMediaChange)
    } else {
      media.addListener(handleMediaChange)
    }

    return () => {
      window.removeEventListener(THEME_EVENT, handleThemeEvent as EventListener)
      window.removeEventListener("storage", handleStorage)
      if (typeof media.removeEventListener === "function") {
        media.removeEventListener("change", handleMediaChange)
      } else {
        media.removeListener(handleMediaChange)
      }
    }
  }, [])

  const setTheme = useCallback((nextTheme: AppTheme) => {
    persistTheme(nextTheme)
    setThemeState(nextTheme)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark")
  }, [setTheme, theme])

  return {
    theme,
    isReady,
    setTheme,
    toggleTheme,
  }
}
