import { describe, expect, it, vi } from 'vitest'
import type { Expense } from '../model/types'
import { ApiError, createExpensesApi, isApiError } from './client'

const expense: Expense = {
  id: 'e1',
  description: 'Tortillas',
  amountCents: 8_500,
  currency: 'MXN',
  category: 'groceries',
  paymentType: 'cash',
  spentOn: '2026-12-24',
  note: '',
  inboxItemId: null,
  billId: null,
  billPeriod: null,
}

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const setup = (response: Response | Error) => {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  return { api: createExpensesApi(fetchMock as unknown as typeof fetch), fetchMock }
}

const call = (fetchMock: ReturnType<typeof vi.fn>) => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  return { url, method: init.method, body: init.body ? JSON.parse(init.body as string) : undefined }
}

describe('expenses API client', () => {
  it('list sends only the filters that are set', async () => {
    const plain = setup(json(200, [expense]))
    expect(await plain.api.listExpenses({ from: '2026-12-01', to: '2026-12-31' })).toEqual([expense])
    expect(call(plain.fetchMock)).toEqual({ url: '/api/expenses?from=2026-12-01&to=2026-12-31', method: 'GET' })

    const filtered = setup(json(200, []))
    await filtered.api.listExpenses({ from: '2026-12-01', to: '2026-12-31', category: 'groceries', paymentType: 'cash' })
    const { url } = call(filtered.fetchMock)
    expect(url).toBe('/api/expenses?from=2026-12-01&to=2026-12-31&category=groceries&paymentType=cash')
  })

  it('creates with a stripped camelCase body and updates with a patch', async () => {
    const { id: _id, inboxItemId: _inboxItemId, billId: _billId, billPeriod: _billPeriod, ...input } = expense
    const create = setup(json(201, expense))
    const created = await create.api.createExpense(input)
    expect(created).toEqual(expense)
    expect(call(create.fetchMock)).toEqual({ url: '/api/expenses', method: 'POST', body: input })

    const patch = setup(json(200, { ...expense, amountCents: 9_000 }))
    await patch.api.updateExpense('e1', { amountCents: 9_000 })
    expect(call(patch.fetchMock)).toEqual({ url: '/api/expenses/e1', method: 'PATCH', body: { amountCents: 9_000 } })
  })

  it('deletes, clearing paymentType sends null, and 409 detail becomes the message', async () => {
    const del = setup(json(204, undefined))
    await expect(del.api.deleteExpense('e1')).resolves.toBeUndefined()
    expect(call(del.fetchMock)).toMatchObject({ url: '/api/expenses/e1', method: 'DELETE' })

    const clear = setup(json(200, { ...expense, paymentType: null }))
    await clear.api.updateExpense('e1', { paymentType: null })
    expect(call(clear.fetchMock)).toEqual({ url: '/api/expenses/e1', method: 'PATCH', body: { paymentType: null } })

    const conflict = setup(json(409, { detail: 'This expense comes from a bill. Change or undo the payment in Bills.' }))
    const error = await conflict.api.updateExpense('e1', { amountCents: 9_000 }).catch((e: unknown) => e)
    expect(isApiError(error)).toBe(true)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).message).toBe('This expense comes from a bill. Change or undo the payment in Bills.')
  })

  it('an API error becomes ApiError with field errors', async () => {
    const invalid = setup(
      json(422, {
        detail: [{ loc: ['body', 'amountCents'], msg: 'Input should be greater than or equal to 1' }],
      }),
    )
    const error = await invalid.api.createExpense({ ...expense, id: undefined } as unknown as never).catch((e: unknown) => e)
    expect(isApiError(error)).toBe(true)
    expect((error as ApiError).status).toBe(422)
    expect((error as ApiError).fieldErrors).toEqual({ amountCents: 'Input should be greater than or equal to 1' })

    const future = setup(json(422, { detail: [{ type: 'value_error', loc: ['body', 'spentOn'], msg: 'must not be in the future' }] }))
    const futureError = await future.api.createExpense({ ...expense }).catch((e: unknown) => e)
    expect((futureError as ApiError).fieldErrors).toEqual({ spentOn: 'must not be in the future' })
  })
})
