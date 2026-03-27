import tseslint from '@typescript-eslint/eslint-plugin'
import tsParser from '@typescript-eslint/parser'
import importPlugin from 'eslint-plugin-import'
import tsdoc from 'eslint-plugin-tsdoc'

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'static/**']
  },
  {
    files: ['src/**/*.{ts,js}'],
    ignores: ['src/types/vendor.d.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        tsconfigRootDir: process.cwd()
      }
    },
    plugins: {
      '@typescript-eslint': tseslint,
      import: importPlugin,
      tsdoc
    },
    rules: {
      'no-console': 'off',
      'tsdoc/syntax': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none'
        }
      ]
    },
    settings: {
      'import/resolver': {
        typescript: {
          project: './tsconfig.json'
        }
      }
    },
    linterOptions: {
      reportUnusedDisableDirectives: true
    }
  }
]
