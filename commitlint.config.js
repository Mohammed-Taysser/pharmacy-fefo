module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Allow longer, descriptive headers (config-conventional defaults to 100).
    'header-max-length': [2, 'always', 120],
  },
};
