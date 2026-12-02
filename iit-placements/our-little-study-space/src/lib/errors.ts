export function extractFriendlyError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!err) return fallback

  let raw = ''
  if (typeof err === 'string') {
    raw = err
  } else if (err instanceof Error) {
    raw = err.message
  } else if (typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    raw = err.message
  }

  if (!raw) return fallback

  const prefix = 'STORAGE_NOT_CONFIGURED:'
  const idx = raw.indexOf(prefix)
  if (idx !== -1) {
    return raw.slice(idx + prefix.length).trim()
  }

  if (raw.toLowerCase().includes('failed to fetch') || raw.toLowerCase().includes('network')) {
    return 'Connection issue — check your internet and try again.'
  }

  return raw
}
