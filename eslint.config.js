import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import jsxA11y from "eslint-plugin-jsx-a11y";

const jsxA11yWarnRules = Object.fromEntries(
    Object.entries(jsxA11y.flatConfigs.recommended.rules).map(([key, val]) => [
        key,
        val === "error" || (Array.isArray(val) && val[0] === "error")
            ? (Array.isArray(val) ? ["warn", ...val.slice(1)] : "warn")
            : val
    ])
);

export default [
    {
        ignores: [
            "dist",
            "coverage",
            "src-tauri",
            "node_modules",
            "scripts/**/*.js",
            ".stryker-sandbox",
            ".stryker-tmp",
            "reports",
            ".gemini",
            "scratch"
        ],
    },

    js.configs.recommended,

    ...tseslint.configs.recommended,

    {
        files: ["**/*.{ts,tsx}"],

        languageOptions: {
            globals: globals.browser,
            parserOptions: {
                ecmaVersion: "latest",
                sourceType: "module",
            },
        },

        plugins: {
            "react-hooks": reactHooks,
            "react-refresh": reactRefresh,
        },

        rules: {
            ...reactHooks.configs.recommended.rules,

            "react-refresh/only-export-components": [
                "warn",
                { allowConstantExport: true },
            ],

            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                    caughtErrorsIgnorePattern: "^_",
                    destructuredArrayIgnorePattern: "^_",
                },
            ],

            "@typescript-eslint/no-explicit-any": "warn",
            "no-else-return": "warn",
            "no-empty": "warn",
        },
    },

    {
        files: ["src/**/*.{ts,tsx}"],
        plugins: {
            "jsx-a11y": jsxA11y,
        },
        rules: {
            ...jsxA11yWarnRules,
        },
    },

    {
        files: ["src/**/*.tsx"],
        ignores: ["src/components/ui/**", "**/*.test.tsx", "**/*.spec.tsx"],
        rules: {
            "no-restricted-syntax": [
                "error",
                {
                    selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea|label|table|thead|tbody|tr|th|td|p|form|aside|h1|h2|h3|h4|h5|h6|ul|ol|li|code|kbd|section|article|main|footer|header|nav|pre)$/]",
                    message: "Raw HTML element is forbidden. Use Design System primitives (@components/ui/*) or composite components (@components/*).",
                },
            ],
        },
    },

    {
        files: ["src/components/*.tsx"],
        ignores: ["src/components/ui/**", "**/*.test.tsx", "**/*.spec.tsx"],
        rules: {
            "no-restricted-syntax": [
                "error",
                {
                    selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea|label|table|thead|tbody|tr|th|td|p|form|aside|h1|h2|h3|h4|h5|h6|ul|ol|li|code|kbd|section|article|main|footer|header|nav|pre)$/]",
                    message: "Raw HTML element is forbidden in composite components. Use Design System primitives (@components/ui/*).",
                },
            ],
        },
    },
];
