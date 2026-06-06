// Flat ESLint config for the pharmacy-fefo monorepo.
// Modeled on the foody house config; adapted for pnpm workspaces + NestJS.
// Enforces: Prettier, kebab-case files/folders, import ordering, and (CLAUDE.md §4)
// a framework-free, isolated domain layer via eslint-plugin-boundaries.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import json from '@eslint/json';
import prettierConfig from 'eslint-config-prettier';
import prettierPlugin from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import importPlugin from 'eslint-plugin-import';
import checkFilePlugin from 'eslint-plugin-check-file';
import boundariesPlugin from 'eslint-plugin-boundaries';
import sonarjs from 'eslint-plugin-sonarjs';
import securityNode from 'eslint-plugin-security-node';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default defineConfig([
  // Never lint build output, deps, or generated declarations
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/*.d.ts',
      '**/generated/**',
    ],
  },

  // Base JS + quality plugins
  {
    files: ['**/*.{js,mjs,cjs,ts}'],
    plugins: { js, sonarjs, 'security-node': securityNode },
    extends: ['js/recommended'],
    rules: {
      ...sonarjs.configs.recommended.rules,
      ...securityNode.configs.recommended.rules,
    },
  },

  // JSON linting
  {
    files: ['**/*.json'],
    ignores: ['**/pnpm-lock.yaml'],
    plugins: { json },
    language: 'json/json',
    extends: ['json/recommended'],
  },

  // TypeScript / Node project rules
  {
    files: ['**/*.{js,ts}'],
    languageOptions: { globals: globals.node },
    plugins: {
      import: importPlugin,
      prettier: prettierPlugin,
      'check-file': checkFilePlugin,
      boundaries: boundariesPlugin,
    },
    settings: {
      // NestJS backend layering (refined per-module from Phase 6+)
      'boundaries/elements': [
        { type: 'app', pattern: 'backend/src/main.ts' },
        { type: 'config', pattern: 'backend/src/config/*' },
        { type: 'common', pattern: 'backend/src/common/*' },
        { type: 'infra', pattern: 'backend/src/infra/*' },
        { type: 'modules', pattern: 'backend/src/modules/*' },
      ],
      'boundaries/ignore': ['**/*.spec.ts', '**/*.e2e-spec.ts', '**/*.d.ts'],
    },
    rules: {
      // Import organization
      'import/order': [
        'warn',
        {
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],

      // Prettier integration
      'prettier/prettier': 'error',

      // Unused vars (allow intentional _ prefixes)
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],

      // Types/interfaces/classes are PascalCase
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'typeLike', format: ['PascalCase'] },
      ],

      // Kebab-case file names (allows app.module.ts via ignoreMiddleExtensions)
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.{ts,js}': 'KEBAB_CASE' },
        { ignoreMiddleExtensions: true },
      ],

      // Kebab-case folders under src/
      'check-file/folder-naming-convention': [
        'error',
        { '**/src/**': 'KEBAB_CASE' },
      ],

      // Keep the domain layer isolated. Per-module import zones are added in Phase 6+
      // as modules land (see CLAUDE.md §4 and BUSINESS_RULES.md).
      'boundaries/element-types': [
        'warn',
        {
          default: 'allow',
          rules: [
            {
              from: 'modules',
              disallow: ['app'],
              message: 'A module must not import the application root.',
            },
          ],
        },
      ],
    },
  },

  // TypeScript recommended
  tseslint.configs.recommended,

  // Frontend (React + Vite) — browser globals, JSX, hooks. After the Node/TS
  // blocks so React rules + prettier apply to the UI workspace.
  {
    files: ['frontend/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      prettier: prettierPlugin,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'prettier/prettier': 'error',
      // shadcn/ui components legitimately use empty-extends interfaces.
      '@typescript-eslint/no-empty-object-type': 'off',
      // Syncing a controlled form from fetched data is an accepted pattern here.
      'react-hooks/set-state-in-effect': 'off',
    },
  },

  // Prettier compatibility (must come last)
  { rules: prettierConfig.rules },
]);
