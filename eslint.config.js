import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  { files: ['src/**', 'examples/**'], languageOptions: { globals: globals.browser } },
  { files: ['scripts/**', 'test/**', '*.config.*'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
);
