import { ChipRow } from '@/components/ChipRow'
import { Button } from '@/components/ui/button'
import { ENERGY_OPTIONS, TIME_OPTIONS, toggle, type NowAnswer } from '../model/lastAnswer'

interface NowQuestionsProps {
  readonly value: NowAnswer
  readonly onChange: (v: NowAnswer) => void
  readonly onAsk: () => void
  readonly onSkip: () => void
  readonly busy?: boolean
}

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
