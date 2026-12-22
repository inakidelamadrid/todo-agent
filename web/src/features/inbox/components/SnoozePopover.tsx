import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import type { SnoozeOption } from '../api/client'
import { optionTime, QUICK_OPTIONS, SNOOZE_LABEL, tomorrowKey } from '../model/snooze'
import type { DateKey } from '../model/types'

interface Props {
  readonly itemName: string
  readonly disabled?: boolean
  readonly onSnooze: (option: SnoozeOption, date?: DateKey) => void
}

export const SnoozePopover = ({ itemName, disabled = false, onSnooze }: Props) => {
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const [date, setDate] = useState('')
  const [now, setNow] = useState(() => new Date())
  const options = useRef<(HTMLButtonElement | null)[]>([])
  const dateId = useId()
  const minDate = tomorrowKey(now)

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setNow(new Date())
      setCustom(false)
      setDate('')
    }
  }
  const choose = (option: SnoozeOption, chosenDate?: DateKey) => {
    onSnooze(option, chosenDate)
    setOpen(false)
  }
  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const buttons = options.current.filter((button): button is HTMLButtonElement => button !== null)
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = current === -1 ? (step === 1 ? 0 : buttons.length - 1) : (current + step + buttons.length) % buttons.length
    buttons[next]?.focus()
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<Button variant="ghost" disabled={disabled} className="max-md:h-11" />}>
        <Clock aria-hidden="true" />
        Snooze
        <span className="sr-only">: {itemName}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-4 p-4">
        <div className="flex flex-col gap-1">
          <PopoverTitle className="font-heading text-lg font-semibold">Snooze this item</PopoverTitle>
          <PopoverDescription>Choose when it should come back.</PopoverDescription>
        </div>
        <div className="flex flex-col gap-1" role="group" aria-label="Snooze options" onKeyDown={moveFocus}>
          {QUICK_OPTIONS.map((option, index) => (
            <Button
              key={option}
              ref={(button) => { options.current[index] = button }}
              type="button"
              variant="ghost"
              autoFocus={index === 0}
              className="h-auto min-h-10 w-full justify-between gap-3 px-2 py-2"
              onClick={() => choose(option)}
            >
              <span>{SNOOZE_LABEL[option]}</span>
              <span className="font-body text-xs font-normal normal-case tracking-normal text-muted-foreground tabular">{optionTime(option, now)}</span>
            </Button>
          ))}
          <Button
            ref={(button) => { options.current[QUICK_OPTIONS.length] = button }}
            type="button"
            variant="ghost"
            aria-expanded={custom}
            aria-controls={dateId}
            className="h-auto min-h-10 w-full justify-between gap-3 px-2 py-2"
            onClick={() => setCustom(true)}
          >
            <span>Pick a date</span>
            <span className="font-body text-xs font-normal normal-case tracking-normal text-muted-foreground">Choose a day</span>
          </Button>
        </div>
        {custom && (
          <form
            id={dateId}
            className="flex flex-col gap-3 border-t pt-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (date >= minDate) choose('date', date)
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${dateId}-input`}>Bring it back on</Label>
              <Input
                id={`${dateId}-input`}
                type="date"
                min={minDate}
                required
                autoFocus
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-11 tabular md:h-8"
              />
            </div>
            <Button type="submit" variant="outline" disabled={!date || date < minDate} className="max-md:h-11">Snooze</Button>
          </form>
        )}
      </PopoverContent>
    </Popover>
  )
}
