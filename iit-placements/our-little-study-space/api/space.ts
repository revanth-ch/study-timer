import type { IncomingMessage, ServerResponse } from 'node:http'
import type { SpaceAction } from './_lib/types.js'
import { SpaceActionError } from './_lib/spaceEngine.js'
import { mutateSpaceState, readSpaceState } from './_lib/storage.js'

type ReqWithBody = IncomingMessage & {
  body?: unknown
  query?: Record<string, string | string[] | undefined>
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  res.setHeader('Pragma', 'no-cache')
  res.end(JSON.stringify(payload))
}

async function parseJsonBody(req: ReqWithBody): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body)
    }
    return req.body
  }

  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

function getSinceVersion(req: ReqWithBody): number | null {
  if (req.query?.sinceVersion) {
    const val = Array.isArray(req.query.sinceVersion)
      ? req.query.sinceVersion[0]
      : req.query.sinceVersion
    const parsed = Number(val)
    return Number.isFinite(parsed) ? parsed : null
  }

  if (req.url) {
    const parsedUrl = new URL(req.url, 'http://localhost')
    const raw = parsedUrl.searchParams.get('sinceVersion')
    if (raw !== null) {
      const parsed = Number(raw)
      return Number.isFinite(parsed) ? parsed : null
    }
  }
  return null
}

export default async function handler(req: ReqWithBody, res: ServerResponse): Promise<void> {
  try {
    if (req.method === 'GET') {
      const sinceVersion = getSinceVersion(req)
      const { state, serverNowMs, storageMode } = await readSpaceState()

      if (sinceVersion !== null && sinceVersion === state.version) {
        sendJson(res, 200, {
          unchanged: true,
          version: state.version,
          serverNowMs,
          storageMode,
        })
        return
      }

      sendJson(res, 200, {
        unchanged: false,
        state,
        serverNowMs,
        storageMode,
      })
      return
    }

    if (req.method === 'POST') {
      const body = (await parseJsonBody(req)) as SpaceAction
      if (!body || typeof body !== 'object' || typeof body.action !== 'string') {
        sendJson(res, 400, { error: 'Invalid request body.' })
        return
      }

      const result = await mutateSpaceState(body)
      sendJson(res, 200, result)
      return
    }

    sendJson(res, 405, { error: 'Method not allowed.' })
  } catch (err) {
    if (err instanceof SpaceActionError) {
      sendJson(res, err.statusCode, { error: err.message })
      return
    }
    const message = err instanceof Error ? err.message : 'Internal server error.'
    sendJson(res, 500, { error: message })
  }
}
