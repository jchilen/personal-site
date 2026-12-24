import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const FEATURE_ISOLATION_MESSAGE =
    'Features are isolated. Move shared code into components/, hooks/, or lib/, and use relative imports within a feature.'

const featureImports = {
    group: ['@/features/*', '**/features/*'],
    message: FEATURE_ISOLATION_MESSAGE,
}

export default defineConfig([
    globalIgnores(['dist']),
    {
        files: ['**/*.{ts,tsx}'],
        extends: [
            js.configs.recommended,
            tseslint.configs.recommended,
            reactHooks.configs.flat.recommended,
            reactRefresh.configs.vite,
        ],
        languageOptions: {
            globals: globals.browser,
        },
    },
    {
        // shadcn's generated components export helpers (like buttonVariants) alongside components
        files: ['src/components/ui/**/*.tsx'],
        rules: {
            'react-refresh/only-export-components': 'off',
        },
    },
    {
        // Feature isolation: shared code and other features must never import from a feature.
        // Inside a feature, import your own files with relative paths (./something).
        files: [
            'src/features/**/*.{ts,tsx}',
            'src/components/**/*.{ts,tsx}',
            'src/hooks/**/*.{ts,tsx}',
            'src/lib/**/*.{ts,tsx}',
            'src/data/**/*.{ts,tsx}',
        ],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [featureImports],
                },
            ],
        },
    },
    {
        // Inside a feature, a relative path can reach another feature too: ../other-feature/file, or
        // ../../other-group/... Files a group shares are still fine: ../rules, or ../components/file.
        // This replaces the rule above for these files, so it repeats that pattern
        files: ['src/features/*/*/**/*.{ts,tsx}'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        featureImports,
                        {
                            regex: '^\\.\\./(\\.\\./|(?!components/)[^/]+/)',
                            message: FEATURE_ISOLATION_MESSAGE,
                        },
                    ],
                },
            ],
        },
    },
])
