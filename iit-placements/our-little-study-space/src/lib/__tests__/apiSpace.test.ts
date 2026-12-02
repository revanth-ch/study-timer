import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import handler from '../../../api/space'

function createMockReqRes(method: 'GET' | 'POST', url: string, body?: unknown) {
  const req = new EventEmitter() as IncomingMessage & { body?: unknown }
  req.method = method
  req.url = url
  if (body !== undefined) {
    req.body = body
  }

  let rawResponse = ''
  const headers: Record<string, string> = {}
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value
    },
    end(chunk?: string) {
      if (chunk) rawResponse += chunk
    },
  } as unknown as ServerResponse

  return {
    req,
    res,
    getResult: () => ({
      status: res.statusCode,
      headers,
      json: JSON.parse(rawResponse),
    }),
  }
}

describe('/api/space HTTP handler integration', () => {
  const tmpFile = path.join(os.tmpdir(), `olss-api-test-${Date.now()}.json`)
  const prevEnv = process.env.STUDY_SPACE_DATA_FILE

  beforeAll(() => {
    process.env.STUDY_SPACE_DATA_FILE = tmpFile
  })

  afterAll(async () => {
    if (prevEnv === undefined) {
      delete process.env.STUDY_SPACE_DATA_FILE
    } else {
      process.env.STUDY_SPACE_DATA_FILE = prevEnv
    }
    await fs.rm(tmpFile, { force: true })
  })

  it('persists live session state, supports sinceVersion short-circuit, and enforces conflicts', async () => {
    // 1. Initial GET initializes state cleanly with no-store cache headers
    const g1 = createMockReqRes('GET', '/api/space')
    await handler(g1.req, g1.res)
    const res1 = g1.getResult()
    expect(res1.status).toBe(200)
    expect(res1.headers['cache-control']).toContain('no-store')
    expect(res1.json.unchanged).toBe(false)
    expect(res1.json.state.version).toBe(1)

    // 2. Start study
    const p1 = createMockReqRes('POST', '/api/space', {
      action: 'start_study',
      note: 'Physics Chapter 4',
    })
    await handler(p1.req, p1.res)
    const resStart = p1.getResult()
    expect(resStart.status).toBe(200)
    expect(resStart.json.state.version).toBe(2)
    expect(resStart.json.state.sessions[0].status).toBe('active')

    // 3. Duplicate start returns 409 Conflict
    const pDup = createMockReqRes('POST', '/api/space', { action: 'start_study' })
    await handler(pDup.req, pDup.res)
    expect(pDup.getResult().status).toBe(409)

    // 4. Conditional GET with matching version returns unchanged: true
    const g2 = createMockReqRes('GET', '/api/space?sinceVersion=2')
    await handler(g2.req, g2.res)
    expect(g2.getResult().json).toMatchObject({ unchanged: true, version: 2 })

    // 5. Partner sends reaction while session is running
    const pReact = createMockReqRes('POST', '/api/space', {
      action: 'send_reaction',
      reactionType: 'keep_going',
    })
    await handler(pReact.req, pReact.res)
    const resReact = pReact.getResult()
    expect(resReact.status).toBe(200)
    expect(resReact.json.state.reactions[0].session_id).toBe(resStart.json.state.sessions[0].id)

    // 6. Reading back from disk without version returns complete persisted state
    const g3 = createMockReqRes('GET', '/api/space')
    await handler(g3.req, g3.res)
    const res3 = g3.getResult()
    expect(res3.json.unchanged).toBe(false)
    expect(res3.json.state.sessions[0].note).toBe('Physics Chapter 4')
    expect(res3.json.state.reactions).toHaveLength(1)
  })
})
