import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { WakingNotice } from './WakingNotice'

const render = (phase: 'waking' | 'gave-up') =>
  renderToStaticMarkup(<WakingNotice phase={phase} onRetry={() => undefined} />)

describe('WakingNotice', () => {
  it('announces the waking phase without an action', () => {
    const html = render('waking')
    expect(html).toContain('role="status"')
    expect(html).toContain('Waking the server')
    expect(html).toContain('It rests when nobody is using it. This takes about a minute.')
    expect(html).not.toContain('<button')
  })

  it('alerts when the server did not wake and offers retry', () => {
    const html = render('gave-up')
    expect(html).toContain('role="alert"')
    expect(html).toContain('The server didn’t wake up')
    expect(html).toContain('Nothing you just did was sent.')
    expect(html).toContain('<button')
    expect(html).toContain('Try again')
  })
})
