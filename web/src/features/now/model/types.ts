import type { Energy, Task, TaskContext } from '@/features/tasks/model/types'

export type Minutes = 5 | 15 | 30 | 60

/** Mirrors `NowRequest` in `api/app/now/schemas.py`. 60 means "60+". */
export interface NowRequest {
  readonly energy: Energy | null
  readonly availableMinutes: Minutes | null
  readonly context: TaskContext | null
}

export interface NowPick {
  readonly task: Task
  readonly why: string
}

/** `pick` is null when nothing fits. */
export interface NowResult {
  readonly suggestionId: string | null
  readonly pick: NowPick | null
  readonly alternates: readonly NowPick[]
}

export type SuggestionAction = 'started' | 'rerolled' | 'not-today'
