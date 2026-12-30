import type { WakeGate } from './wakeGate'

export type FieldErrors = Readonly<Record<string, string>>

/** Typed failure for every non-2xx response or network error (status 0). */
export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: FieldErrors
  readonly maybeSaved: boolean

  constructor(status: number, message: string, fieldErrors: FieldErrors = {}, maybeSaved = false) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.maybeSaved = maybeSaved
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

interface ValidationItem {
  readonly loc?: readonly (string | number)[]
  readonly msg?: string
}

/** Map FastAPI 422 `detail` items to `{ camelCaseField: message }`. */
export const toFieldErrors = (detail: unknown): FieldErrors =>
  Array.isArray(detail)
    ? Object.fromEntries(
        (detail as readonly ValidationItem[])
          .filter((d) => d.loc && d.loc.length > 1)
          .map((d) => [String(d.loc![d.loc!.length - 1]), d.msg ?? 'Invalid value']),
      )
    : {}

const messageFor = (status: number, detail: unknown): string => {
  if (typeof detail === 'string') return detail
  if (status === 401) return 'The API rejected the key'
  if (status === 404) return 'Not found'
  if (status === 422) return 'Some fields are invalid'
  return `Request failed (${status})`
}

export type Fetch = typeof fetch

export type GetToken = () => Promise<string | null>

export type OnAuthFailure = (status: 401 | 403) => void

/**
 * Build `request` around an injectable fetch (tests pass a mock) and an optional token getter.
 * The token is read per call and never stored; a missing, null or failing getter sends no header.
 * An optional gate holds the request until the API is awake. The wait comes before the token,
 * which lives about as long as a wake-up takes. A request is sent at most once.
 */
export const createRequest = (
  fetchImpl: Fetch,
  base: string,
  getToken?: GetToken,
  onAuthFailure?: OnAuthFailure,
  gate?: Pick<WakeGate, 'ensureAwake' | 'noteAnswer'>,
) => {
  const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    if (gate) await gate.ensureAwake()
    const token = getToken ? await getToken().catch(() => null) : null
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {
      throw new ApiError(0, 'Can’t reach the bills API', {}, method !== 'GET')
    })
    if (response.status === 204) {
      gate?.noteAnswer()
      return undefined as T
    }
    // `null` means the body isn't JSON (a host's own page, say); a JSON `null` is `{ value: null }`.
    const parsed = await response.json().then(
      (value: unknown) => ({ value }),
      () => null,
    )
    if (parsed) gate?.noteAnswer()
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) onAuthFailure?.(response.status)
      const detail = (parsed?.value as { detail?: unknown } | null | undefined)?.detail
      throw new ApiError(
        response.status,
        messageFor(response.status, detail),
        response.status === 422 ? toFieldErrors(detail) : {},
        method !== 'GET' && response.status >= 500,
      )
    }
    if (!parsed) throw new ApiError(0, 'The server isn’t ready yet. Try again in a minute.', {}, method !== 'GET')
    return parsed.value as T
  }

  return request
}
