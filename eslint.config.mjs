// ESLint 扁平配置：常规规则集；排版交给 Prettier。
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

const nodeGlobals = {...globals.node};
const ignores = ['node_modules/**', 'out/**', 'demo_raw/**', '.tools/**', '.worktrees/**', 'archive/**'];

export default [
  {ignores},
  {linterOptions: {reportUnusedDisableDirectives: 'error'}},
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,jsx}'],
    languageOptions: {ecmaVersion: 'latest', globals: nodeGlobals},
    rules: {
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-throw-literal': 'error',
      'no-return-await': 'error',
      'prefer-promise-reject-errors': 'error',
      'no-unneeded-ternary': 'error',
      'no-useless-return': 'error',
      'dot-notation': 'error',
      'object-shorthand': 'error',
      'no-shadow': 'error',
    },
  },
  {
    files: ['selection-engine/web/public/**/*.js'],
    languageOptions: {ecmaVersion: 'latest', sourceType: 'module', globals: {...globals.browser}},
  },
  ...tseslint.config({
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [...tseslint.configs.recommended],
    languageOptions: {globals: nodeGlobals},
  }),
  prettier,
];
