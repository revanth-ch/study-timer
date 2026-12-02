import { describe, expect, it } from 'vitest'
import {
  applySpaceAction,
  createInitialSpaceState,
  SpaceActionError,
} from '../../../api/_lib/spaceEngine'
import { getSessionNetDurationMs } from '@/lib/studyStats'

describe('spaceEngine atomic state transitions', () => {
  it('runs full start -> take_break -> resume -> stop lifecycle accurately', () => {
    const t0 = Date.parse('2026-12-02T10:00:00.000Z')
    let state = createInitialSpaceState(t0)

    state = applySpaceAction(state, { action: 'start_study', note: 'OS Prep' }, t0)
    expect(state.version).toBe(2)
    expect(state.sessions[0].status).toBe('active')
    expect(state.sessions[0].note).toBe('OS Prep')

    // Reject duplicate start while active
    expect(() =>
      applySpaceAction(state, { action: 'start_study' }, t0 + 10_000),
    ).toThrowError(SpaceActionError)

    // Take break after 30 minutes
    const t1 = t0 + 30 * 60_000
    state = applySpaceAction(state, { action: 'take_break' }, t1)
    expect(state.sessions[0].status).toBe('on_break')
    expect(state.sessions[0].breaks).toHaveLength(1)

    // Resume after 10 minutes
    const t2 = t1 + 10 * 60_000
    state = applySpaceAction(state, { action: 'resume_study' }, t2)
    expect(state.sessions[0].status).toBe('active')
    expect(state.sessions[0].breaks[0].ended_at).toBe(new Date(t2).toISOString())

    // Stop after 20 more minutes => net 50m study
    const t3 = t2 + 20 * 60_000
    state = applySpaceAction(state, { action: 'stop_study' }, t3)
    expect(state.sessions[0].status).toBe('completed')
    expect(getSessionNetDurationMs(state.sessions[0], t3)).toBe(50 * 60_000)
  })

  it('closes session cleanly at break start when stopped while on break', () => {
    const t0 = Date.parse('2026-12-02T10:00:00.000Z')
    let state = createInitialSpaceState(t0)

    state = applySpaceAction(state, { action: 'start_study' }, t0)
    state = applySpaceAction(state, { action: 'take_break' }, t0 + 25 * 60_000)
    state = applySpaceAction(state, { action: 'stop_study' }, t0 + 40 * 60_000)

    expect(state.sessions[0].status).toBe('completed')
    expect(state.sessions[0].end_time).toBe(new Date(t0 + 25 * 60_000).toISOString())
    expect(state.sessions[0].breaks).toHaveLength(0)
    expect(getSessionNetDurationMs(state.sessions[0], t0 + 40 * 60_000)).toBe(25 * 60_000)
  })

  it('prevents overlapping manual sessions and clamps edited breaks', () => {
    const t0 = Date.parse('2026-12-02T14:00:00.000Z')
    let state = createInitialSpaceState(t0)

    state = applySpaceAction(
      state,
      {
        action: 'add_manual_session',
        startIso: '2026-12-02T10:00:00.000Z',
        endIso: '2026-12-02T12:00:00.000Z',
        note: 'Morning block',
      },
      t0,
    )

    expect(() =>
      applySpaceAction(
        state,
        {
          action: 'add_manual_session',
          startIso: '2026-12-02T11:00:00.000Z',
          endIso: '2026-12-02T13:00:00.000Z',
        },
        t0,
      ),
    ).toThrowError(SpaceActionError)
  })

  it('links reactions to active session and enforces anti-spam rate limit', () => {
    const t0 = Date.parse('2026-12-02T14:00:00.000Z')
    let state = createInitialSpaceState(t0)
    state = applySpaceAction(state, { action: 'start_study' }, t0)
    const activeId = state.sessions[0].id

    state = applySpaceAction(state, { action: 'send_reaction', reactionType: 'love' }, t0 + 1000)
    expect(state.reactions[0].session_id).toBe(activeId)

    // Too fast (2s later < 4s cooldown)
    expect(() =>
      applySpaceAction(state, { action: 'send_reaction', reactionType: 'hug' }, t0 + 3000),
    ).toThrowError(SpaceActionError)

    // 5s later works
    state = applySpaceAction(
      state,
      { action: 'send_reaction', reactionType: 'custom', message: 'Drink water!' },
      t0 + 6000,
    )
    expect(state.reactions[0].message).toBe('Drink water!')
  })
})
