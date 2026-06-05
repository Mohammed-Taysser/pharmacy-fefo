import 'dotenv/config';

import { defineConfig } from 'prisma/config';

// Prisma 7: connection URL + migrate config live here (no longer in schema.prisma).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
