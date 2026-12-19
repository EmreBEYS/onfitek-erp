import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@modules': resolve('src/modules'),
      '@database': resolve('src/database'),
      '@services': resolve('src/services'),
      '@migrations': resolve('migrations')
    }
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' }
})
