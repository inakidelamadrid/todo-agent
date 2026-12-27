import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { Task } from '@/features/tasks/model/types'
import { DEFAULT_MINUTES } from '../model/timer'
import { FocusTimer } from './FocusTimer'
import { LengthPicker } from './LengthPicker'

const task: Task = {
  id: 'preview', title: 'Call the dentist', notes: '', size: 'S', energy: 'low', context: 'phone',
  doDate: null, dueDate: null, firstStep: 'Find the number on the last invoice', parentId: null, status: 'active', snoozedUntil: null,
}

/** Dev screen for `#dev-focus`: always a 1-minute timer. FE-050 removes it. */
export const FocusTimerPreview = () => {
  const [minutes, setMinutes] = useState<number>(DEFAULT_MINUTES)
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])

  const restart = (label: string) => {
    toast(label)
    setStartedAt(Date.now())
    setNow(Date.now())
  }

  return (
    <div className="mx-auto flex max-w-[44rem] flex-col gap-8 px-4 py-6 md:px-8 md:py-12">
      <LengthPicker value={minutes} onChange={setMinutes} />
      <FocusTimer
        task={task}
        plannedMinutes={1}
        startedAt={startedAt}
        now={now}
        onDone={() => restart('Done')}
        onMoreTime={() => restart('Need more time')}
        onStuck={() => restart('Stuck')}
        onStop={() => restart('Stop')}
      />
    </div>
  )
}
