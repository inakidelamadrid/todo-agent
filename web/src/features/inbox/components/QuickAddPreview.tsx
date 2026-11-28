import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { QuickAdd, type QuickAddProps } from './QuickAdd'

type PreviewState = QuickAddProps['status']

const STATES: readonly PreviewState[] = ['idle', 'sending', 'error']

const SAMPLE = 'call dentist next week\nbuy cat food\npay gym 600'

/** Dev-only `#dev-quick-add`: QuickAdd with fixture props and a state switcher. FE-037 wires the real one. */
export const QuickAddPreview = () => {
  const [state, setState] = useState<PreviewState>('idle')
  const [open, setOpen] = useState(true)
  const [value, setValue] = useState(SAMPLE)

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="label-caps text-3xl md:text-4xl">Quick add preview</h1>
        <div role="group" aria-label="Preview state" className="flex gap-1 rounded-lg border p-1">
          {STATES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={state === s}
              onClick={() => {
                setState(s)
                setOpen(true)
              }}
              className={cn(
                'label-caps rounded-md px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                state === s ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setOpen(true)}>Open</Button>
        <Button variant="ghost" onClick={() => setValue('')}>Clear text</Button>
        <Button variant="ghost" onClick={() => setValue('All the things. '.repeat(225))}>Fill 3,600 characters</Button>
      </div>
      <p className="text-sm text-muted-foreground">Save switches to sending for a moment, then back to idle with the text cleared.</p>
      <QuickAdd
        open={open}
        value={value}
        status={state}
        onChange={setValue}
        onOpenChange={setOpen}
        onSubmit={() => {
          setState('sending')
          window.setTimeout(() => {
            setState('idle')
            setValue('')
            setOpen(false)
          }, 1200)
        }}
      />
    </div>
  )
}
