import { describe, expect, it, vi } from 'vitest'
import type { Task } from '@/features/tasks/model/types'
import type { NowRequest } from '../model/types'
import { createNowApi } from './client'

const task: Task = {
  id: 't1',
  title: 'Call dentist',
  notes: '',
  size: 'S',
  energy: 'low',
  context: 'phone',
  doDate: null,
  dueDate: '2026-12-27',
  firstStep: 'Find the number',
  parentId: null,
  status: 'active',
  snoozedUntil: null,
}
const dto = { ...task, createdAt: '2026-12-26T10:00:00Z', updatedAt: '2026-12-26T10:00:00Z' }
const request: NowRequest = { energy: 'low', availableMinutes: 15, context: null }

const setup = (body: unknown) => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  return { api: createNowApi(fetchMock as unknown as typeof fetch, '/api', async () => 'tok'), fetchMock }
}

const call = (fetchMock: ReturnType<typeof vi.fn>) => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, method: init.method, body: JSON.parse(init.body as string) }
}

describe('now client', () => {
  it('askNow maps a pick and alternates', async () => {
    const { api, fetchMock } = setup({
      suggestionId: 's1',
      task: dto,
      why: 'Due tomorrow.',
      alternates: [{ task: { ...dto, id: 't2' }, why: 'A good next step.' }],
    })
    expect(await api.askNow(request)).toEqual({
      suggestionId: 's1',
      pick: { task, why: 'Due tomorrow.' },
      alternates: [{ task: { ...task, id: 't2' }, why: 'A good next step.' }],
    })
    expect(call(fetchMock)).toEqual({ url: '/api/now', method: 'POST', body: request })
  })

  it('askNow maps nothing-fits to pick null', async () => {
    const { api } = setup({ suggestionId: null, task: null, why: null, alternates: [] })
    expect(await api.askNow(request)).toEqual({ suggestionId: null, pick: null, alternates: [] })
  })

  it('recordAction posts the action', async () => {
    const { api, fetchMock } = setup({ suggestionId: 's1', action: 'not-today', task: dto })
    await expect(api.recordAction('s1', 'not-today')).resolves.toBeUndefined()
    expect(call(fetchMock)).toEqual({ url: '/api/now/s1/action', method: 'POST', body: { action: 'not-today' } })
  })
})
