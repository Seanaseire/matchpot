import { existsSync } from 'node:fs'

import { defineConfig } from 'prisma/config'

// Next.js reads .env.local and the Prisma CLI reads only .env. Load .env.local here so both
// tools use one file. Guarded because .env.local is gitignored and absent on the host.
if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local')
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
})
