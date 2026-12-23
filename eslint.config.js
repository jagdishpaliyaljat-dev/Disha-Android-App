import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'dev-dist/**',
      '.archive/**',
      'reports/**',
      'android/**',
      'app/**',
      'release-*/**',
      'playstore-release*/**',
      'latest-*/**',
      'build-*/**',
      'apk-build/**',
      'downloaded-apk/**',
      'android-builds/**',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    rules: {
      'no-unused-vars': 'warn',
      'no-undef': 'off',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-debugger': 'error',
      'no-duplicate-case': 'error',
    },
  },
  {
    // Temporary baseline for 5 pre-existing early-return hooks violations
    // across separate code-lock groups. Keep rules-of-hooks as 'error' for
    // every other file in src/ and remove entries as each file is fixed.
    files: [
      'src/components/AIImportModal.tsx',
      'src/components/QuestionTable.tsx',
      'src/components/admin/AdminThemeToggle.tsx',
      'src/components/news/ArticleTable.tsx',
      'src/components/payment/PremiumUpgradeModal.tsx',
    ],
    rules: {
      'react-hooks/rules-of-hooks': 'warn',
    },
  },
];

