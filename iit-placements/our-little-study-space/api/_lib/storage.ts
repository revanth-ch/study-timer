import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { SpaceAction, SpaceState } from './types.js'
import { applySpaceAction, createInitialSpaceState, SpaceActionError } from './spaceEngine.js'

const REDIS_KEY = 'our_little_study_space:state:v1'

function getLocalDbFile(): string {
  return process.env.STUDY_SPACE_DATA_FILE || path.resolve(process.cwd(), '.study-space-data.json')
}

const CAS_LUA_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if not cur then
  if ARGV[1] == '0' then
    redis.call('SET', KEYS[1], ARGV[2])
    return 'OK'
  end
  return 'CONFLICT'
end
local decoded = cjson.decode(cur)
if tostring(decoded.version) == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 'OK'
end
return 'CONFLICT'
`

interface RedisConfig {
  url: string
  token: string
}

function getRedisConfig(): RedisConfig | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''

  if (url && token) {
    return { url: url.replace(/\/+$/, ''), token }
  }
  return null
}

function isEphemeralVercelWithoutStorage(): boolean {
  return Boolean(process.env.VERCEL && !getRedisConfig())
}

async function redisCommand<T = unknown>(
  cfg: RedisConfig,
  commandArgs: Array<string | number>,
): Promise<T> {
  const response = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commandArgs),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Redis error (${response.status}): ${text}`)
  }

  const data = (await response.json()) as { result?: T; error?: string }
  if (data.error) {
    throw new Error(`Redis command failed: ${data.error}`)
  }
  return data.result as T
}

function normalizeState(raw: Partial<SpaceState>): SpaceState {
  const base = createInitialSpaceState()
  return {
    ...base,
    ...raw,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
      custom_status_messages: {
        ...base.settings.custom_status_messages,
        ...(raw.settings?.custom_status_messages ?? {}),
      },
    },
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    partnerNotes: Array.isArray(raw.partnerNotes) ? raw.partnerNotes : [],
  }
}

async function readLocalFileState(): Promise<SpaceState> {
  try {
    const content = await fs.readFile(getLocalDbFile(), 'utf8')
    return normalizeState(JSON.parse(content) as Partial<SpaceState>)
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      const initial = createInitialSpaceState()
      await writeLocalFileState(initial)
      return initial
    }
    throw err
  }
}

async function writeLocalFileState(state: SpaceState): Promise<void> {
  const dbFile = getLocalDbFile()
  const tmpPath = `${dbFile}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), 'utf8')
  await fs.rename(tmpPath, dbFile)
}

let localMutationQueue: Promise<unknown> = Promise.resolve()

export async function readSpaceState(): Promise<{
  state: SpaceState
  serverNowMs: number
  storageMode: 'redis' | 'file'
}> {
  if (isEphemeralVercelWithoutStorage()) {
    throw new SpaceActionError(
      'STORAGE_NOT_CONFIGURED: Connect Upstash Redis (or Vercel KV) in Vercel Storage to persist sessions across devices.',
      503,
    )
  }

  const serverNowMs = Date.now()
  const redis = getRedisConfig()

  if (redis) {
    const rawJson = await redisCommand<string | null>(redis, ['GET', REDIS_KEY])
    if (!rawJson) {
      const initial = createInitialSpaceState(serverNowMs)
      await redisCommand(redis, ['EVAL', CAS_LUA_SCRIPT, 1, REDIS_KEY, '0', JSON.stringify(initial)])
      return { state: initial, serverNowMs, storageMode: 'redis' }
    }
    return {
      state: normalizeState(JSON.parse(rawJson) as Partial<SpaceState>),
      serverNowMs,
      storageMode: 'redis',
    }
  }

  const state = await readLocalFileState()
  return { state, serverNowMs, storageMode: 'file' }
}

export async function mutateSpaceState(action: SpaceAction): Promise<{
  state: SpaceState
  serverNowMs: number
  storageMode: 'redis' | 'file'
}> {
  if (isEphemeralVercelWithoutStorage()) {
    throw new SpaceActionError(
      'STORAGE_NOT_CONFIGURED: Connect Upstash Redis (or Vercel KV) in Vercel Storage to persist sessions across devices.',
      503,
    )
  }

  const redis = getRedisConfig()

  if (redis) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const serverNowMs = Date.now()
      const rawJson = await redisCommand<string | null>(redis, ['GET', REDIS_KEY])
      const expectedVersion = rawJson
        ? String((JSON.parse(rawJson) as Partial<SpaceState>).version ?? 0)
        : '0'
      const currentState = rawJson
        ? normalizeState(JSON.parse(rawJson) as Partial<SpaceState>)
        : createInitialSpaceState(serverNowMs)

      const nextState = applySpaceAction(currentState, action, serverNowMs)
      const casResult = await redisCommand<string>(redis, [
        'EVAL',
        CAS_LUA_SCRIPT,
        1,
        REDIS_KEY,
        expectedVersion,
        JSON.stringify(nextState),
      ])

      if (casResult === 'OK') {
        return { state: nextState, serverNowMs, storageMode: 'redis' }
      }
    }

    throw new SpaceActionError('Sync conflict while saving. Please try again.', 409)
  }

  // Serialize local file mutations so concurrent requests never overwrite one another
  const result = localMutationQueue.then(async () => {
    const serverNowMs = Date.now()
    const current = await readLocalFileState()
    const next = applySpaceAction(current, action, serverNowMs)
    await writeLocalFileState(next)
    return { state: next, serverNowMs, storageMode: 'file' as const }
  })

  localMutationQueue = result.catch(() => {})
  return result
}
