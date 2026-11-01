import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx,mdx}",
    "./components/**/*.{ts,tsx,mdx}",
    "./pages/**/*.{ts,tsx,mdx}",
  ],
  safelist: [
    "!bg-amber-50",
    "!bg-amber-100",
    "!bg-amber-200",
    "!bg-amber-300",
    "!text-amber-700",
    "!text-amber-800",
    "!text-amber-900",
    "!border-amber-200",
    "!border-amber-300",
    "!border-amber-400",
    "!bg-emerald-50",
    "!bg-emerald-100",
    "!bg-emerald-200",
    "!bg-emerald-600",
    "!text-emerald-700",
    "!text-emerald-800",
    "!text-emerald-900",
    "!border-emerald-200",
    "!border-emerald-300",
    "!border-emerald-400",
    "!border-emerald-500",
    "!bg-sky-100",
    "!text-sky-800",
    "!border-sky-200",
    "!bg-rose-100",
    "!text-rose-800",
    "!border-rose-200",
    "!bg-slate-100",
    "!text-slate-700",
    "!border-slate-200",
    "ring-amber-300",
    "ring-emerald-300",
    "ring-emerald-400",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--ds-bg)",
        surface: "var(--ds-surface)",
        "surface-modal": "var(--ds-surface-modal)",
        text: "var(--ds-text)",
        muted: "var(--ds-muted)",
        border: "var(--ds-border)",
        primary: "var(--ds-primary)",
        accent: "var(--ds-accent)",
        background: "var(--ds-bg)",
        foreground: "var(--ds-text)",
        card: "var(--ds-surface)",
        "card-foreground": "var(--ds-text)",
        popover: "var(--ds-surface)",
        "popover-foreground": "var(--ds-text)",
        secondary: "var(--ds-surface-2)",
        "secondary-foreground": "var(--ds-text)",
        "primary-foreground": "#ffffff",
        "muted-foreground": "var(--ds-muted)",
        "accent-foreground": "var(--ds-text)",
        destructive: "var(--color-danger-border)",
        "destructive-foreground": "var(--color-danger-text)",
        input: "var(--ds-border)",
        ring: "var(--ds-primary)",
        gold: "#d4af37",
        silver: "#9ca3af",
        bronze: "#b87333",
        brand: {
          blue: "var(--brand-blue)",
          blueViolet: "var(--brand-blue-violet)",
          purple: "var(--brand-purple)",
          purpleVibrant: "var(--brand-purple-vibrant)",
          purpleDark: "var(--brand-purple-dark)",
          blueDark: "var(--brand-blue-dark)",
        },
      },
      backgroundImage: {
        "brand-gradient": "var(--gradient-brand)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
      },
      fontFamily: {
        display: [
          "var(--font-sans)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        sans: [
          "var(--font-sans)",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      spacing: {
        "space-0": "var(--space-0)",
        "space-1": "var(--space-1)",
        "space-2": "var(--space-2)",
        "space-3": "var(--space-3)",
        "space-4": "var(--space-4)",
        "space-5": "var(--space-5)",
        "space-6": "var(--space-6)",
        "space-7": "var(--space-7)",
        "space-8": "var(--space-8)",
        "space-9": "var(--space-9)",
        "space-10": "var(--space-10)",
      },
      fontSize: {
        display: [
          "var(--font-size-display)",
          {
            lineHeight: "var(--line-height-display)",
            letterSpacing: "var(--tracking-display)",
            fontWeight: "var(--font-weight-bold)",
          },
        ],
        title: [
          "var(--font-size-title)",
          {
            lineHeight: "var(--line-height-title)",
            letterSpacing: "var(--tracking-title)",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        h1: [
          "var(--font-size-h1)",
          {
            lineHeight: "var(--line-height-h1)",
            letterSpacing: "var(--tracking-h1)",
            fontWeight: "var(--font-weight-bold)",
          },
        ],
        h2: [
          "var(--font-size-h2)",
          {
            lineHeight: "var(--line-height-h2)",
            letterSpacing: "var(--tracking-h2)",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        h3: [
          "var(--font-size-h3)",
          {
            lineHeight: "var(--line-height-h3)",
            letterSpacing: "var(--tracking-h3)",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        h4: [
          "var(--font-size-h4)",
          {
            lineHeight: "var(--line-height-h4)",
            letterSpacing: "var(--tracking-h4)",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        h5: [
          "var(--font-size-h5)",
          {
            lineHeight: "var(--line-height-h5)",
            letterSpacing: "var(--tracking-tight)",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        h6: [
          "var(--font-size-h6)",
          {
            lineHeight: "var(--line-height-h6)",
            letterSpacing: "0",
            fontWeight: "var(--font-weight-semibold)",
          },
        ],
        "body-lg": [
          "var(--font-size-body-lg)",
          {
            lineHeight: "var(--line-height-body-lg)",
            fontWeight: "var(--font-weight-regular)",
          },
        ],
        body: [
          "var(--font-size-body)",
          {
            lineHeight: "var(--line-height-body)",
            fontWeight: "var(--font-weight-regular)",
          },
        ],
        "body-sm": [
          "var(--font-size-body-sm)",
          {
            lineHeight: "var(--line-height-body-sm)",
            fontWeight: "var(--font-weight-regular)",
          },
        ],
        caption: [
          "var(--font-size-caption)",
          {
            lineHeight: "var(--line-height-caption)",
            fontWeight: "var(--font-weight-medium)",
          },
        ],
        label: [
          "var(--font-size-label)",
          {
            lineHeight: "var(--line-height-label)",
            fontWeight: "var(--font-weight-medium)",
          },
        ],
        ui: [
          "var(--font-size-ui)",
          {
            lineHeight: "var(--line-height-ui)",
            fontWeight: "var(--font-weight-medium)",
          },
        ],
        small: [
          "var(--font-size-small)",
          {
            lineHeight: "var(--line-height-small)",
            fontWeight: "var(--font-weight-regular)",
          },
        ],
        micro: [
          "var(--font-size-micro)",
          {
            lineHeight: "var(--line-height-micro)",
            fontWeight: "var(--font-weight-medium)",
          },
        ],
        tiny: [
          "var(--font-size-tiny)",
          {
            lineHeight: "var(--line-height-tiny)",
            fontWeight: "var(--font-weight-medium)",
          },
        ],
      },
    },
  },
  plugins: [
    plugin(({ addBase, theme }) => {
      const fontDisplay = theme("fontFamily.display") as string[] | string;
      const fontSans = theme("fontFamily.sans") as string[] | string;

      const toFontFamily = (value: string | string[]) =>
        Array.isArray(value) ? value.join(", ") : value;

      const getSize = (key: string) => {
        const allSizes = theme("fontSize") as Record<
          string,
          | string
          | [string, { lineHeight?: string; letterSpacing?: string; fontWeight?: string }]
          | undefined
        >;
        const entry = allSizes?.[key];

        if (Array.isArray(entry)) {
          const [fontSize, options] = entry;
          return {
            fontSize,
            ...(options?.lineHeight ? { lineHeight: options.lineHeight } : {}),
            ...(options?.letterSpacing
              ? { letterSpacing: options.letterSpacing }
              : {}),
            ...(options?.fontWeight ? { fontWeight: options.fontWeight } : {}),
          };
        }

        if (typeof entry === "string") {
          return { fontSize: entry };
        }

        return {
          fontSize: "inherit",
        };
      };

      addBase({
        h1: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-bold)",
          ...getSize("h1"),
        },
        h2: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-semibold)",
          ...getSize("h2"),
        },
        h3: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-semibold)",
          ...getSize("h3"),
        },
        h4: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-semibold)",
          ...getSize("h4"),
        },
        h5: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-semibold)",
          ...getSize("h5"),
        },
        h6: {
          fontFamily: toFontFamily(fontDisplay),
          fontWeight: "var(--font-weight-semibold)",
          ...getSize("h6"),
        },
        p: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-regular)",
          ...getSize("body"),
        },
        li: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-regular)",
          ...getSize("body"),
        },
        small: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-medium)",
          ...getSize("caption"),
        },
        label: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-medium)",
          ...getSize("ui"),
        },
        a: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-regular)",
          ...getSize("body"),
        },
        nav: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-medium)",
          ...getSize("ui"),
        },
        button: {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-medium)",
          ...getSize("ui"),
        },
        "input, textarea, select": {
          fontFamily: toFontFamily(fontSans),
          fontWeight: "var(--font-weight-medium)",
          ...getSize("ui"),
        },
      });
    }),
  ],
};

export default config;
