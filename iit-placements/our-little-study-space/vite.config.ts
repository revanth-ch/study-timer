import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'

const srcDir = decodeURIComponent(new URL('./src', import.meta.url).pathname).replace(
  /^\/([A-Za-z]:)/,
  '$1',
)

function localStudyApiPlugin(): Plugin {
  return {
    name: 'local-study-space-api',
    configureServer(server) {
      server.middlewares.use('/api/space', async (req, res, next) => {
        try {
          const mod = await server.ssrLoadModule('/api/space.ts')
          await mod.default(req, res)
        } catch (err) {
          next(err)
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localStudyApiPlugin()],
  resolve: {
    alias: {
      '@': srcDir,
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['recharts'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
