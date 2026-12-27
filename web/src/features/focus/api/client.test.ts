import { describe, expect, it, vi } from 'vitest'
import { createFocusApi } from './client'

const setup = (body: unknown) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  return { api: createFocusApi(fetchMock as unknown as typeof fetch, '/api', async () => 'tok'), fetchMock }
}

const call = (fetchMock: ReturnType<typeof vi.fn>) => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, method: init.method, body: JSON.parse(init.body as string) }
}

describe('focus client', () => {
  it('startSession posts taskId and plannedMinutes', async () => {
    const { api, fetchMock } = setup({ id: 'f1' })
    expect(await api.startSession('t1', 25)).toBe('f1')
    expect(call(fetchMock)).toEqual({ url: '/api/focus-sessions', method: 'POST', body: { taskId: 't1', plannedMinutes: 25 } })
  })

  it('endSession patches the outcome', async () => {
    const { api, fetchMock } = setup({ id: 'f1' })
    await api.endSession('f1', 'more-time')
    expect(call(fetchMock)).toEqual({ url: '/api/focus-sessions/f1', method: 'PATCH', body: { outcome: 'more-time' } })
  })
})
