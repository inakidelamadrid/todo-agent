import { describe, expect, it, vi } from 'vitest'
import { createWakeGate, FRESH_MS, GIVE_UP_MS, isPong, needsWake, PAUSE_MS } from './wakeGate'

/** A gate on a fake clock: pausing moves the clock, so nothing waits in real time. */
const setup = (ping: () => Promise<boolean>) => {
  const clock = { time: 1_000_000 }
  const advance = (ms: number) => {
    clock.time += ms
  }
  const pingMock = vi.fn(ping)
  const pause = vi.fn(async (ms: number) => advance(ms))
  return { gate: createWakeGate({ ping: pingMock, now: () => clock.time, pause }), ping: pingMock, pause, advance }
}

const never = async () => false
const always = async () => true

describe('needsWake', () => {
  it.each([
    ['no answer yet', null, true],
    ['just now', 0, false],
    ['exactly 10 minutes ago', FRESH_MS, false],
    ['more than 10 minutes ago', FRESH_MS + 1, true],
  ])('%s', (_name, age, expected) => {
    const now = 5_000_000
    expect(needsWake(age === null ? null : now - age, now)).toBe(expected)
  })
})

describe('isPong', () => {
  it('accepts the exact answer', () => {
    expect(isPong({ ping: 'pong' })).toBe(true)
  })

  it.each([[null], [undefined], ['pong'], [{}], [{ ping: 'other' }]])('refuses %j', (body) => {
    expect(isPong(body)).toBe(false)
  })
})

describe('wake gate', () => {
  it('does not ping after a recent answer', async () => {
    const { gate, ping } = setup(always)
    gate.noteAnswer()
    await gate.ensureAwake()
    expect(ping).not.toHaveBeenCalled()
    expect(gate.phase()).toBe('awake')
  })

  it('pings when there was no answer yet, then trusts the pong', async () => {
    const { gate, ping } = setup(always)
    await gate.ensureAwake()
    await gate.ensureAwake()
    expect(ping).toHaveBeenCalledTimes(1)
  })

  it('pings again when the last answer is more than 10 minutes old', async () => {
    const { gate, ping, advance } = setup(always)
    gate.noteAnswer()
    advance(FRESH_MS + 1)
    await gate.ensureAwake()
    expect(ping).toHaveBeenCalledTimes(1)
  })

  it('wakes on the third ping, pausing between them', async () => {
    const { gate, ping, pause } = setup(always)
    ping.mockResolvedValueOnce(false).mockResolvedValueOnce(false)
    await gate.ensureAwake()
    expect(ping).toHaveBeenCalledTimes(3)
    expect(pause.mock.calls).toEqual([[PAUSE_MS], [PAUSE_MS]])
    expect(gate.phase()).toBe('awake')
  })

  it('counts a ping that rejects as "not yet"', async () => {
    const { gate, ping } = setup(always)
    ping.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await gate.ensureAwake()
    expect(ping).toHaveBeenCalledTimes(2)
  })

  it('shares one wake-up between five callers', async () => {
    const { gate, ping } = setup(always)
    ping.mockResolvedValueOnce(false)
    await Promise.all(Array.from({ length: 5 }, () => gate.ensureAwake()))
    expect(ping).toHaveBeenCalledTimes(2)
  })

  it('gives up after 3 minutes and rejects every caller', async () => {
    const { gate, ping } = setup(never)
    const results = await Promise.allSettled([gate.ensureAwake(), gate.ensureAwake()])
    results.forEach((result) =>
      expect(result).toMatchObject({
        status: 'rejected',
        reason: { name: 'ApiError', status: 0, message: 'The server didn’t wake up. Nothing was sent.' },
      }),
    )
    expect(ping).toHaveBeenCalledTimes(GIVE_UP_MS / PAUSE_MS)
    expect(gate.phase()).toBe('gave-up')
  })

  it('starts again from zero after giving up', async () => {
    const { gate, ping } = setup(never)
    await gate.ensureAwake().catch(() => undefined)
    ping.mockClear()
    ping.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    await gate.ensureAwake()
    expect(ping).toHaveBeenCalledTimes(2)
    expect(gate.phase()).toBe('awake')
  })

  it('tells subscribers each change once, and nothing after unsubscribing', async () => {
    const { gate, ping, advance } = setup(always)
    ping.mockResolvedValueOnce(false)
    const seen: string[] = []
    const unsubscribe = gate.subscribe(() => seen.push(gate.phase()))
    await Promise.all([gate.ensureAwake(), gate.ensureAwake()])
    expect(seen).toEqual(['waking', 'awake'])

    unsubscribe()
    advance(FRESH_MS + 1)
    await gate.ensureAwake()
    expect(seen).toEqual(['waking', 'awake'])
  })
})
