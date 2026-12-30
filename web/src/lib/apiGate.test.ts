import { describe, expect, it, vi } from 'vitest'
import { createPing } from './apiGate'

const setup = (body: string) => {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(body, { status: 200 }))
  return { ping: createPing(fetchMock), fetchMock }
}

describe('ping', () => {
  it('accepts a pong, asking without credentials or cache', async () => {
    const { ping, fetchMock } = setup('{"ping":"pong"}')
    await expect(ping()).resolves.toBe(true)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/ping')
    expect(init).toMatchObject({ cache: 'no-store', credentials: 'omit' })
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    expect(new Headers(init?.headers).has('Authorization')).toBe(false)
  })

  it('does not take an HTML answer for a pong', async () => {
    const { ping } = setup('<!doctype html><title>Starting…</title>')
    await expect(ping().catch(() => false)).resolves.toBe(false)
  })
})
