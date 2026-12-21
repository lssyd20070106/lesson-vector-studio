import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

function deriveModelsEndpoint(chatEndpoint: string): string {
  const cleaned = chatEndpoint.trim().replace(/\/+$/, '')
  if (cleaned.endsWith('/chat/completions')) {
    return cleaned.slice(0, -'/chat/completions'.length) + '/models'
  }
  if (
    cleaned.endsWith('/v1') ||
    cleaned.endsWith('/v3') ||
    cleaned.endsWith('/v4') ||
    cleaned.endsWith('/openai')
  ) {
    return `${cleaned}/models`
  }
  return cleaned.replace(/\/completions$/, '/models')
}

function llmProxyPlugin(): Plugin {
  const handler = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url !== '/api/llm-proxy' || req.method !== 'POST') {
      next()
      return
    }
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
      }
      const raw = Buffer.concat(chunks).toString('utf8')
      const body = JSON.parse(raw) as {
        action?: 'chat' | 'list_models'
        endpoint: string
        apiKey: string
        payload?: Record<string, unknown>
      }
      if (!body.endpoint) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: '缺少 endpoint' }))
        return
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (body.apiKey) {
        headers.Authorization = `Bearer ${body.apiKey}`
      }

      if (body.action === 'list_models') {
        const modelsUrl = deriveModelsEndpoint(body.endpoint)
        const upstream = await fetch(modelsUrl, {
          method: 'GET',
          headers,
        })
        const text = await upstream.text()
        res.statusCode = upstream.status
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json')
        res.end(text)
        return
      }

      if (!body.payload) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: '缺少 payload' }))
        return
      }

      const upstream = await fetch(body.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body.payload),
      })
      const text = await upstream.text()
      res.statusCode = upstream.status
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json')
      res.end(text)
    } catch (err) {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json')
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : '本地代理请求上游模型失败',
        }),
      )
    }
  }

  return {
    name: 'chalkgrid-llm-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req, res, next)
      })
    },
  }
}

const isSingleFile = process.env.SINGLEFILE === '1'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    llmProxyPlugin(),
    ...(isSingleFile ? [viteSingleFile()] : []),
  ],
  build: isSingleFile
    ? {
        outDir: 'dist-portable',
        assetsInlineLimit: 100_000_000,
        chunkSizeWarningLimit: 5000,
      }
    : {
        outDir: 'dist',
        chunkSizeWarningLimit: 700,
      },
  server: {
    host: true,
    port: 5178,
  },
  preview: {
    host: true,
    port: 4178,
  },
})
