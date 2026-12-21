import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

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
        endpoint: string
        apiKey: string
        payload: Record<string, unknown>
      }
      if (!body.endpoint || !body.payload) {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: '缺少 endpoint 或 payload' }))
        return
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (body.apiKey) {
        headers.Authorization = `Bearer ${body.apiKey}`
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

export default defineConfig({
  plugins: [react(), tailwindcss(), llmProxyPlugin()],
  server: {
    host: true,
    port: 5178,
  },
  preview: {
    host: true,
    port: 4178,
  },
})
