import { describe, expect, it, vi } from 'vitest'
import { createInboxApi, isApiError } from './client'

const empty = {
  status: 'new',
  size: null,
  energy: null,
  context: null,
  firstStep: null,
  body: null,
  amountCents: null,
  currency: null,
  doDate: null,
  dueDate: null,
  snoozedUntil: null,
  createdAt: '2026-11-28T10:00:00Z',
}

const taskDto = {
  ...empty,
  id: 'i1',
  dumpId: 'd1',
  type: 'task',
  summary: 'Call dentist',
  confidence: 'high',
  size: 'S',
  energy: 'low',
  context: 'phone',
  firstStep: 'Find the number',
  doDate: '2026-12-01',
}

const expenseDto = { ...empty, id: 'i2', dumpId: 'd1', type: 'expense', summary: 'Gym', confidence: 'medium', amountCents: 60000, currency: 'MXN' }

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const setup = (response: Response) => {
  const fetchMock = vi.fn(async () => response)
  return { api: createInboxApi(fetchMock as unknown as typeof fetch, '/api', async () => 'tok'), fetchMock }
}

const call = (fetchMock: ReturnType<typeof vi.fn>) => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, method: init.method, body: init.body ? JSON.parse(init.body as string) : undefined }
}

describe('inbox client', () => {
  it('postDump sends source web', async () => {
    const { api, fetchMock } = setup(json(201, [taskDto]))
    const items = await api.postDump('call dentist')
    expect(call(fetchMock)).toEqual({ url: '/api/inbox/dumps', method: 'POST', body: { rawText: 'call dentist', source: 'web' } })
    expect(items.map((i) => i.id)).toEqual(['i1'])
  })

  it('listInbox maps items', async () => {
    const { api, fetchMock } = setup(json(200, [taskDto, expenseDto]))
    const [task, expense] = await api.listInbox()
    expect(call(fetchMock)).toMatchObject({ url: '/api/inbox', method: 'GET' })
    expect(task).toEqual({
      id: 'i1',
      dumpId: 'd1',
      type: 'task',
      summary: 'Call dentist',
      confidence: 'high',
      createdAt: '2026-11-28T10:00:00Z',
      size: 'S',
      energy: 'low',
      context: 'phone',
      doDate: '2026-12-01',
      dueDate: null,
      firstStep: 'Find the number',
    })
    expect(expense).toMatchObject({ type: 'expense', amountCents: 60000, currency: 'MXN' })
    expect(expense).not.toHaveProperty('status')
    expect(expense).not.toHaveProperty('size')
  })

  it('422 on postDump exposes field errors', async () => {
    const { api } = setup(json(422, { detail: [{ loc: ['body', 'rawText'], msg: 'String should have at least 1 character' }] }))
    const error = await api.postDump(' ').catch((e: unknown) => e)
    expect(isApiError(error) && error.status).toBe(422)
    expect(isApiError(error) && error.fieldErrors).toEqual({ rawText: 'String should have at least 1 character' })
  })

  it('acceptItem posts edits when given', async () => {
    const task = { id: 't1', title: 'Call the dentist', notes: '', size: 'M', energy: 'low', context: 'phone', doDate: null, dueDate: null, firstStep: '', parentId: null, status: 'active', snoozedUntil: null, createdAt: 'x' }
    const { api, fetchMock } = setup(json(200, { item: { ...taskDto, status: 'accepted' }, task }))
    const result = await api.acceptItem('i1', { title: 'Call the dentist', size: 'M' })
    expect(call(fetchMock)).toEqual({ url: '/api/inbox/i1/accept', method: 'POST', body: { title: 'Call the dentist', size: 'M' } })
    expect(result.task).not.toHaveProperty('createdAt')
    expect(result.item.id).toBe('i1')
  })

  it('acceptItem without edits sends no body', async () => {
    const { api, fetchMock } = setup(json(200, { item: taskDto, task: { id: 't1' } }))
    await api.acceptItem('i1')
    expect(call(fetchMock)).toEqual({ url: '/api/inbox/i1/accept', method: 'POST', body: undefined })
  })

  it('discardItem posts to /inbox/{id}/discard', async () => {
    const { api, fetchMock } = setup(json(200, { ...taskDto, status: 'discarded' }))
    await api.discardItem('i1')
    expect(call(fetchMock)).toMatchObject({ url: '/api/inbox/i1/discard', method: 'POST' })
  })

  it('snoozeItem sends option and date', async () => {
    const { api, fetchMock } = setup(json(200, { ...taskDto, status: 'snoozed', snoozedUntil: '2026-12-04' }))
    await api.snoozeItem('i1', 'date', '2026-12-04')
    expect(call(fetchMock)).toEqual({ url: '/api/inbox/i1/snooze', method: 'POST', body: { option: 'date', date: '2026-12-04' } })
  })

  it('acceptAll posts the confidence threshold', async () => {
    const { api, fetchMock } = setup(json(200, { accepted: [{ itemId: 'i1', taskId: 't1' }], skipped: 2 }))
    const result = await api.acceptAll(0.9)
    expect(call(fetchMock)).toEqual({ url: '/api/inbox/accept-all?minConfidence=0.9', method: 'POST', body: undefined })
    expect(result.accepted).toHaveLength(1)
  })
})
