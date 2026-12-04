export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'dev-dist/**',
      '.archive/**',
      'reports/**',
      'android/**',
      'release-*/**',
      'playstore-release*/**',
      'latest-*/**',
      'build-*/**',
      'apk-build/**',
      'downloaded-apk/**',
      'android-builds/**',
      '**/*.ts',
      '**/*.tsx',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    rules: {
      'no-unused-vars': 'warn',
      'no-undef': 'off',
    },
  },
];

