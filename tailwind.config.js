/** @type {import('tailwindcss').Config} */
const withAlpha = (cssVar) => ({ opacityValue }) =>
  opacityValue === undefined
    ? `var(${cssVar})`
    : `color-mix(in srgb, var(${cssVar}) calc(${opacityValue} * 100%), transparent)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // --- SURFACE ---
        surface:                      withAlpha("--color-surface"),
        "surface-dim":                withAlpha("--color-surface-dim"),
        "surface-bright":             withAlpha("--color-surface-bright"),
        "surface-container-lowest":   withAlpha("--color-surface-container-lowest"),
        "surface-container-low":      withAlpha("--color-surface-container-low"),
        "surface-container":          withAlpha("--color-surface-container"),
        "surface-container-high":     withAlpha("--color-surface-container-high"),
        "surface-container-highest":  withAlpha("--color-surface-container-highest"),
        "surface-variant":            withAlpha("--color-surface-variant"),
        "surface-variant-low":        withAlpha("--color-surface-container-low"),
        "surface-variant-high":       withAlpha("--color-surface-container-high"),
        "on-surface":                 withAlpha("--color-on-surface"),
        "on-surface-variant":         withAlpha("--color-on-surface-variant"),
        "inverse-surface":            withAlpha("--color-inverse-surface"),
        "inverse-on-surface":         withAlpha("--color-inverse-on-surface"),
        "surface-tint":               withAlpha("--color-surface-tint"),

        // --- OUTLINE ---
        outline:                      withAlpha("--color-outline"),
        "outline-variant":            withAlpha("--color-outline-variant"),

        // --- PRIMARY ---
        primary:                      withAlpha("--color-primary"),
        "on-primary":                 withAlpha("--color-on-primary"),
        "primary-container":          withAlpha("--color-primary-container"),
        "on-primary-container":       withAlpha("--color-on-primary-container"),
        "inverse-primary":            withAlpha("--color-inverse-primary"),

        // --- SECONDARY ---
        secondary:                    withAlpha("--color-secondary"),
        "on-secondary":               withAlpha("--color-on-secondary"),
        "secondary-container":        withAlpha("--color-secondary-container"),
        "on-secondary-container":     withAlpha("--color-on-secondary-container"),

        // --- TERTIARY ---
        tertiary:                     withAlpha("--color-tertiary"),
        "on-tertiary":                withAlpha("--color-on-tertiary"),
        "tertiary-container":         withAlpha("--color-tertiary-container"),
        "on-tertiary-container":      withAlpha("--color-on-tertiary-container"),

        // --- ERROR ---
        error:                        withAlpha("--color-error"),
        "on-error":                   withAlpha("--color-on-error"),
        "error-container":            withAlpha("--color-error-container"),
        "on-error-container":         withAlpha("--color-on-error-container"),

        // --- BACKGROUND ---
        background:                   withAlpha("--color-background"),
        "on-background":              withAlpha("--color-on-background"),

        // --- SIDEBAR ---
        sidebar:                      withAlpha("--color-sidebar"),
        "on-sidebar":                 withAlpha("--color-on-sidebar"),

        // --- ESPECÍFICOS ---
        "grid-container":             withAlpha("--color-grid-container"),
      },
      fontFamily: {
        sans: ["'DM Sans'", "sans-serif"],
        "dm-sans": ["'DM Sans'", "sans-serif"],
        playfair: ["'DM Sans'", "sans-serif"],
        serif: ["'DM Sans'", "sans-serif"],
        mono: ["'DM Sans'", "sans-serif"],
      },
      fontSize: {
        "display-sm":         ["calc(2.25rem * var(--broto-font-scale, 1))",   { lineHeight: "1.2", fontWeight: "400" }],
        "headline-lg":        ["calc(2.5rem * var(--broto-font-scale, 1))",    { lineHeight: "1.2", fontWeight: "400" }],
        "headline-lg-mobile": ["calc(2rem * var(--broto-font-scale, 1))",      { lineHeight: "1.2", fontWeight: "400" }],
        "headline-md":        ["calc(1.75rem * var(--broto-font-scale, 1))",   { lineHeight: "1.3", fontWeight: "400" }],
        "headline-sm":        ["calc(1.375rem * var(--broto-font-scale, 1))",  { lineHeight: "1.4", fontWeight: "400" }],
        "title-lg":           ["calc(1.25rem * var(--broto-font-scale, 1))",   { lineHeight: "1.4", fontWeight: "500" }],
        "title-md":           ["calc(1.125rem * var(--broto-font-scale, 1))",  { lineHeight: "1.4", fontWeight: "500" }],
        "title-sm":           ["calc(1rem * var(--broto-font-scale, 1))",      { lineHeight: "1.4", fontWeight: "500" }],
        "body-lg":            ["calc(1.125rem * var(--broto-font-scale, 1))",  { lineHeight: "1.6", fontWeight: "400" }],
        "body-md":            ["calc(1rem * var(--broto-font-scale, 1))",      { lineHeight: "1.6", fontWeight: "400" }],
        "body-sm":            ["calc(0.875rem * var(--broto-font-scale, 1))",  { lineHeight: "1.5", fontWeight: "400" }],
        "label-lg":           ["calc(0.9375rem * var(--broto-font-scale, 1))", { lineHeight: "1.3", fontWeight: "500" }],
        "label-md":           ["calc(0.875rem * var(--broto-font-scale, 1))",  { lineHeight: "1.2", fontWeight: "500" }],
        "label-sm":           ["calc(0.75rem * var(--broto-font-scale, 1))",   { lineHeight: "1.2", fontWeight: "500" }],
        "label-xs":           ["calc(0.6875rem * var(--broto-font-scale, 1))", { lineHeight: "1.2", fontWeight: "500" }],
      },
      borderRadius: {
        sm:      "0.25rem",
        DEFAULT: "0.5rem",
        md:      "0.75rem",
        lg:      "1rem",
        xl:      "1.5rem",
        full:    "9999px",
      },
      spacing: {
        unit: "0.5rem",
      },
    },
  },
  plugins: [],
};
