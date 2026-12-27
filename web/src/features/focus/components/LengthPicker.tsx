import { ChipRow } from '@/components/ChipRow'
import { LENGTH_OPTIONS } from '../model/timer'

export const LengthPicker = ({ value, onChange }: { readonly value: number; readonly onChange: (minutes: number) => void }) => (
  <ChipRow name="Length" question="How long?" options={LENGTH_OPTIONS} selected={value} onPick={onChange} />
)
