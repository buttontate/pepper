import js from '@eslint/js';
import compat from 'eslint-plugin-compat';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', '.vitest', 'playwright-report', 'test-results', '.superpowers']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
    rules: {
      // Node runs some of these files directly, so a relative import must name the real file.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[.][.]?(?:/.*)?(?<![.](?:ts|tsx|css|svg|png|json))$',
              message: 'Write the file extension (.ts or .tsx) in relative imports.',
            },
          ],
        },
      ],
    },
  },
  {
    // The rules engine touches nothing outside itself (spec 8.1). Its tests are not held to this.
    files: ['src/engine/**/*.ts'],
    ignores: ['src/engine/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'localStorage',
        'crypto',
        'performance',
        'Date',
        'setTimeout',
        'setInterval',
        'fetch',
        'sessionStorage',
        'indexedDB',
        'navigator',
        'globalThis',
        'self',
        'XMLHttpRequest',
        'WebSocket',
        'requestAnimationFrame',
      ],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }],
      // This entry replaces the one above for engine files, so the file-extension pattern is written again.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[.][.]?(?:/.*)?(?<![.](?:ts|tsx|css|svg|png|json))$',
              message: 'Write the file extension (.ts or .tsx) in relative imports.',
            },
            { regex: '^[.][.]/', message: 'Nothing under src/engine/ imports from outside it.' },
            { regex: '^[^.]', message: 'The engine imports only its own files.' },
          ],
        },
      ],
    },
  },
  {
    // Browser features newer than the floor in .browserslistrc. Tests run in Node and jsdom, never in an old browser.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/**/*.test.{ts,tsx}',
      'src/test/**',
      'src/engine/testkit.ts',
      'src/bots/testkit.ts',
      'src/app/controller.testkit.ts',
      'src/app/states.ts',
      'src/ui/testkit.tsx',
    ],
    extends: [compat.configs['flat/recommended']],
  },
]);
