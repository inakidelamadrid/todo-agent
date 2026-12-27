import type { KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ENERGY_OPTIONS, TIME_OPTIONS, toggle, type NowAnswer } from '../model/lastAnswer'

interface NowQuestionsProps {
  readonly value: NowAnswer
  readonly onChange: (v: NowAnswer) => void
  readonly onAsk: () => void
  readonly onSkip: () => void
  readonly busy?: boolean
}

const ARROW_STEP: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }

/** Arrow keys walk the row, wrapping at both ends. */
const moveFocus = (e: KeyboardEvent<HTMLDivElement>) => {
  const step = ARROW_STEP[e.key]
  if (!step) return
  e.preventDefault()
  const chips = [...e.currentTarget.querySelectorAll('button')]
  chips[(chips.indexOf(e.target as HTMLButtonElement) + step + chips.length) % chips.length]?.focus()
}

const ChipRow = <T extends string | number>({ name, question, options, selected, onPick }: {
  readonly name: string
  readonly question: string
  readonly options: readonly { value: T; label: string }[]
  readonly selected: T | null
  readonly onPick: (value: T) => void
}) => (
  <div className="flex flex-col gap-3">
    <div>
      <p className="label-caps text-xs tracking-[0.08em] text-muted-foreground">{name}</p>
      <p className="mt-1 text-lg">{question}</p>
    </div>
    <div role="group" aria-label={`${name}: ${question}`} onKeyDown={moveFocus} className="flex flex-wrap gap-2">
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={selected === option.value}
          // One tab stop per row: the pressed chip, or the first.
          tabIndex={(selected === null ? index === 0 : selected === option.value) ? 0 : -1}
          onClick={() => onPick(option.value)}
          className={cn(
            'h-11 min-w-18 rounded-md px-4 text-base font-medium tabular-nums outline-none transition-[background-color,opacity] duration-200 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
            selected === option.value ? 'bg-muted' : selected !== null && 'opacity-55',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
)

/** Two optional questions before "What now?" picks a task. */
export const NowQuestions = ({ value, onChange, onAsk, onSkip, busy = false }: NowQuestionsProps) => (
  <div className="flex flex-col gap-8">
    <ChipRow
      name="Energy"
      question="How's your energy?"
      options={ENERGY_OPTIONS}
      selected={value.energy}
      onPick={(energy) => onChange(toggle(value, 'energy', energy))}
    />
    <ChipRow
      name="Time"
      question="How much time?"
      options={TIME_OPTIONS}
      selected={value.availableMinutes}
      onPick={(minutes) => onChange(toggle(value, 'availableMinutes', minutes))}
    />
    <div className="flex gap-2">
      <Button className="h-11 px-6" disabled={busy} onClick={onAsk}>Show me</Button>
      <Button variant="ghost" className="h-11 px-4" disabled={busy} onClick={onSkip}>Skip</Button>
    </div>
  </div>
)
