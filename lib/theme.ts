export type AppTheme = "light" | "dark"

export const THEME_STORAGE_KEY = "qs-theme"
export const THEME_EVENT = "qs-theme-change"

const isTheme = (value: string | null): value is AppTheme =>
  value === "light" || value === "dark"

export const isThemeLightLockedPath = (pathname: string): boolean =>
  pathname === "/login" ||
  pathname === "/renovar" ||
  pathname.startsWith("/renovar/") ||
  pathname.startsWith("/resetar-senha") ||
  pathname.startsWith("/completar-cadastro") ||
  pathname.startsWith("/onboarding")

export const getStoredTheme = (): AppTheme | null => {
  if (typeof window === "undefined") return null
  const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
  return isTheme(storedTheme) ? storedTheme : null
}

export const getSystemTheme = (): AppTheme => {
  if (typeof window === "undefined") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export const resolveTheme = (): AppTheme => getStoredTheme() ?? getSystemTheme()

export const applyTheme = (theme: AppTheme) => {
  if (typeof document === "undefined") return

  const root = document.documentElement
  root.classList.toggle("dark", theme === "dark")
  root.setAttribute("data-theme", theme)
  root.style.colorScheme = theme

  if (document.body) {
    document.body.setAttribute("data-theme", theme)
    document.body.style.colorScheme = theme
  }
}

export const setTheme = (theme: AppTheme) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  applyTheme(theme)
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { theme } }))
}

export const getThemeInitScript = () =>
  `(() => {
    try {
      const storageKey = "${THEME_STORAGE_KEY}";
      const raw = window.localStorage.getItem(storageKey);
      const isTheme = raw === "light" || raw === "dark";
      const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      const pathname = window.location.pathname || "";
      const forceLightTheme =
        pathname === "/login" ||
        pathname === "/renovar" ||
        pathname.startsWith("/renovar/") ||
        pathname.startsWith("/resetar-senha") ||
        pathname.startsWith("/completar-cadastro") ||
        pathname.startsWith("/onboarding");
      const theme = forceLightTheme ? "light" : (isTheme ? raw : (prefersDark ? "dark" : "light"));
      const root = document.documentElement;
      root.classList.toggle("dark", theme === "dark");
      root.setAttribute("data-theme", theme);
      root.style.colorScheme = theme;

      const applyToBody = () => {
        if (!document.body) return;
        document.body.setAttribute("data-theme", theme);
        document.body.style.colorScheme = theme;
      };

      applyToBody();
      document.addEventListener("DOMContentLoaded", applyToBody, { once: true });
    } catch (_) {
      // no-op
    }
  })();`

export const getHeadHydrationGuardScript = () =>
  `(() => {
    try {
      const sanitize = () => {
        const head = document.head;
        if (!head) return;
        const mutatedNodes = head.querySelectorAll("div[id^='brk_']");
        mutatedNodes.forEach((node) => {
          if (!node.hasAttribute("hidden")) {
            node.setAttribute("hidden", "");
          }
          node.removeAttribute("id");
        });
      };

      sanitize();

      const head = document.head;
      if (!head || typeof MutationObserver === "undefined") return;

      const observer = new MutationObserver(() => sanitize());
      observer.observe(head, {
        subtree: true,
        attributes: true,
        attributeFilter: ["id", "hidden"],
      });

      window.addEventListener(
        "load",
        () => {
          observer.disconnect();
        },
        { once: true },
      );
    } catch (_) {
      // no-op
    }
  })();`
