// Loaded by jest (setupFiles) BEFORE any module import, so the app boots against
// the isolated test database and stays silent.
process.env.DATABASE_URL =
  'postgresql://app:app@localhost:5432/pharmacy_fefo_test';
process.env.NODE_ENV = 'test';
