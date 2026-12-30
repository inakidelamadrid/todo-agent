import { describe, expect, it, vi } from 'vitest'
import { ApiError, createRequest, toFieldErrors } from './api'

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const setup = (response: Response | Error) => {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  return { request: createRequest(fetchMock as unknown as typeof fetch, '/api'), fetchMock }
}

describe('request', () => {
  it.each([
    [401, { detail: 'Invalid or missing API key' }, 'Invalid or missing API key'],
    [404, { detail: 'Bill not found' }, 'Bill not found'],
    [500, null, 'Request failed (500)'],
  ])('maps %s to ApiError', async (status, body, message) => {
    const { request } = setup(json(status, body))
    const error = await request('GET', '/bills').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status, message })
  })

  it('turns a 422 into ApiError with field errors', async () => {
    const detail = [
      { loc: ['body', 'estimatedCents'], msg: 'Input should be greater than or equal to 0' },
      { loc: ['body', 'dueDay'], msg: 'Input should be less than or equal to 31' },
    ]
    const { request } = setup(json(422, { detail }))
    const error = (await request('POST', '/bills', {}).catch((e: unknown) => e)) as ApiError
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({
      estimatedCents: 'Input should be greater than or equal to 0',
      dueDay: 'Input should be less than or equal to 31',
    })
  })

  it('turns a network failure into ApiError', async () => {
    const { request } = setup(new TypeError('Failed to fetch'))
    await expect(request('GET', '/bills')).rejects.toMatchObject({ status: 0, message: 'Can’t reach the bills API' })
  })

  it('ignores non-array 422 details', () => {
    expect(toFieldErrors('Bill is not due')).toEqual({})
  })
})

describe('request with a token getter', () => {
  const TOKEN = 'session-token-abc'

  const setupAuth = (getToken: (() => Promise<string | null>) | undefined, status = 200) => {
    const fetchMock = vi.fn(async () => json(status, status === 200 ? [] : { detail: 'Invalid or missing credentials' }))
    return { request: createRequest(fetchMock as unknown as typeof fetch, '/api', getToken), fetchMock }
  }

  const headersOf = (fetchMock: ReturnType<typeof vi.fn>, index = 0) =>
    (fetchMock.mock.calls[index] as [string, RequestInit])[1].headers as Record<string, string>

  it('adds a bearer header when a token is returned', async () => {
    const { request, fetchMock } = setupAuth(async () => TOKEN)
    await request('GET', '/bills')
    expect(headersOf(fetchMock)).toEqual({ Accept: 'application/json', Authorization: `Bearer ${TOKEN}` })
  })

  it('sends no header when the token is null', async () => {
    const { request, fetchMock } = setupAuth(async () => null)
    await request('GET', '/bills')
    expect(headersOf(fetchMock)).not.toHaveProperty('Authorization')
  })

  it('sends no header, and still sends the request, when the getter rejects', async () => {
    const { request, fetchMock } = setupAuth(async () => {
      throw new Error('clerk is down')
    })
    await expect(request('GET', '/bills')).resolves.toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(headersOf(fetchMock)).not.toHaveProperty('Authorization')
  })

  it('asks for a fresh token on every request', async () => {
    const getToken = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')
    const { request, fetchMock } = setupAuth(getToken)
    await request('GET', '/bills')
    await request('GET', '/bills')
    expect(getToken).toHaveBeenCalledTimes(2)
    expect(headersOf(fetchMock, 0).Authorization).toBe('Bearer first')
    expect(headersOf(fetchMock, 1).Authorization).toBe('Bearer second')
  })

  it('never puts the token in a thrown ApiError', async () => {
    const { request } = setupAuth(async () => TOKEN, 401)
    const error = (await request('GET', '/bills').catch((e: unknown) => e)) as ApiError
    expect(error.status).toBe(401)
    expect(JSON.stringify({ ...error, message: error.message, stack: error.stack })).not.toContain(TOKEN)
  })

  it('leaves existing calls unchanged without a getter', async () => {
    const { request, fetchMock } = setupAuth(undefined)
    await request('POST', '/bills', { name: 'CFE' })
    expect(headersOf(fetchMock)).toEqual({ Accept: 'application/json', 'Content-Type': 'application/json' })
  })

  it('calls onAuthFailure for 401 and still throws ApiError', async () => {
    const onAuthFailure = vi.fn()
    const fetchMock = vi.fn(async () => json(401, { detail: 'Invalid or missing credentials' }))
    const request = createRequest(fetchMock as unknown as typeof fetch, '/api', undefined, onAuthFailure)

    await expect(request('GET', '/bills')).rejects.toMatchObject({ status: 401 })
    expect(onAuthFailure).toHaveBeenCalledTimes(1)
    expect(onAuthFailure).toHaveBeenCalledWith(401)
  })

  it('does not call onAuthFailure for 500', async () => {
    const onAuthFailure = vi.fn()
    const fetchMock = vi.fn(async () => json(500, null))
    const request = createRequest(fetchMock as unknown as typeof fetch, '/api', undefined, onAuthFailure)

    await expect(request('GET', '/bills')).rejects.toMatchObject({ status: 500 })
    expect(onAuthFailure).not.toHaveBeenCalled()
  })
})

const HTML = '<!doctype html><title>Starting…</title>'

const html = (status: number, body: string = HTML) => new Response(body, { status, headers: { 'Content-Type': 'text/html' } })

const ambiguous: [string, () => Response | Error][] = [
  ['a network failure', () => new TypeError('Failed to fetch')],
  ['a 504', () => json(504, null)],
  ['an HTML 200', () => html(200)],
]

describe('maybeSaved', () => {
  it.each(ambiguous)('is true for a POST with %s', async (_name, response) => {
    const { request } = setup(response())
    await expect(request('POST', '/inbox/dumps', { rawText: 'x' })).rejects.toMatchObject({ maybeSaved: true })
  })

  it.each(ambiguous)('is false for a GET with %s', async (_name, response) => {
    const { request } = setup(response())
    await expect(request('GET', '/bills')).rejects.toMatchObject({ maybeSaved: false })
  })

  it.each([401, 404, 422])('is false when the API refuses a POST with %s', async (status) => {
    const { request } = setup(json(status, { detail: 'Refused' }))
    await expect(request('POST', '/bills', {})).rejects.toMatchObject({ status, maybeSaved: false })
  })
})

describe('answers that are not JSON', () => {
  it.each([
    ['an HTML page', html(200)],
    ['an empty body', html(200, '')],
  ])('turns a 200 with %s into ApiError 0, without the body', async (_name, response) => {
    const { request } = setup(response)
    const error = (await request('GET', '/bills').catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, message: 'The server isn’t ready yet. Try again in a minute.' })
    expect(JSON.stringify({ ...error, stack: error.stack })).not.toContain(HTML)
  })

  it('keeps a JSON null as a success', async () => {
    const { request } = setup(json(200, null))
    await expect(request('GET', '/bills')).resolves.toBeNull()
  })

  it('resolves a 204 to undefined', async () => {
    const { request } = setup(new Response(null, { status: 204 }))
    await expect(request('DELETE', '/bills/1')).resolves.toBeUndefined()
  })

  it('keeps the status of a 502 with an HTML page', async () => {
    const { request } = setup(html(502))
    await expect(request('GET', '/bills')).rejects.toMatchObject({ name: 'ApiError', status: 502, message: 'Request failed (502)' })
  })
})

describe('request with a gate', () => {
  const setupGate = (respond: () => Promise<Response>, ensureAwake: () => Promise<void> = async () => undefined) => {
    const calls: string[] = []
    const gate = {
      ensureAwake: vi.fn(async () => {
        calls.push('gate')
        await ensureAwake()
      }),
      noteAnswer: vi.fn(),
    }
    const getToken = vi.fn(async () => {
      calls.push('token')
      return 'tok'
    })
    const fetchMock = vi.fn(async () => {
      calls.push('fetch')
      return respond()
    })
    const request = createRequest(fetchMock as unknown as typeof fetch, '/api', getToken, undefined, gate)
    return { request, calls, gate, getToken, fetchMock }
  }

  it('waits for the gate, then gets the token, then sends', async () => {
    let wakeUp = () => {}
    const { request, calls } = setupGate(
      async () => json(200, []),
      () => new Promise((resolve) => (wakeUp = resolve)),
    )
    const pending = request('GET', '/bills')
    await new Promise((resolve) => setTimeout(resolve))
    expect(calls).toEqual(['gate'])

    wakeUp()
    await pending
    expect(calls).toEqual(['gate', 'token', 'fetch'])
  })

  it('passes on the gate’s error, asks for no token and sends nothing', async () => {
    const error = new ApiError(0, 'The server didn’t wake up. Nothing was sent.')
    const { request, getToken, fetchMock } = setupGate(
      async () => json(200, []),
      () => Promise.reject(error),
    )
    await expect(request('POST', '/bills', {})).rejects.toMatchObject({ maybeSaved: false })
    expect(getToken).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a JSON 200', 1, () => json(200, [])],
    ['a 204', 1, () => new Response(null, { status: 204 })],
    ['a JSON 404', 1, () => json(404, { detail: 'Bill not found' })],
    ['an HTML 502', 0, () => html(502)],
    ['an HTML 200', 0, () => html(200)],
  ])('%s: noted as an answer %s time(s)', async (_name, times, respond) => {
    const { request, gate } = setupGate(async () => respond())
    await request('GET', '/bills').catch(() => undefined)
    expect(gate.noteAnswer).toHaveBeenCalledTimes(times)
  })

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the host times out', async () => html(504)],
    ['the answer is not JSON', async () => html(200)],
  ])('sends a POST exactly once when %s', async (_name, respond) => {
    const { request, fetchMock } = setupGate(respond)
    await expect(request('POST', '/inbox/dumps', { rawText: 'x' })).rejects.toBeInstanceOf(ApiError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
