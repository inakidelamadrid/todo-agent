/** Calm inbox zero: one paid-coloured station on a short line. No streaks, no counts. */
export const InboxZero = () => (
  <div className="flex flex-col items-center gap-5 px-6 py-14 text-center">
    <svg viewBox="0 0 160 40" className="w-40" aria-hidden="true">
      <line x1="12" x2="148" y1="20" y2="20" stroke="var(--paid)" strokeWidth="6" strokeLinecap="round" opacity="0.35" />
      <circle cx="80" cy="20" r="9" fill="var(--card)" stroke="var(--paid)" strokeWidth="4" />
    </svg>
    <div className="max-w-sm">
      <h3 className="font-heading text-2xl font-semibold">All clear</h3>
      <p className="mt-2 leading-relaxed text-muted-foreground">
        Nothing waiting on you. Capture anything with <kbd className="rounded border px-1.5 font-mono text-sm text-foreground">/</kbd>.
      </p>
    </div>
  </div>
)
