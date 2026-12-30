import { WakingNotice } from '@/components/WakingNotice'
import { apiGate } from '@/lib/apiGate'
import { useWakeNotice } from '@/lib/useWakeNotice'
import { reloadFailed } from './reloadFailed'

export const WakingNoticeContainer = () => {
  const phase = useWakeNotice()
  if (!phase) return null

  const retry = async () => {
    try {
      await apiGate.ensureAwake()
      await reloadFailed()
    } catch {
      // The gate remains gave-up; failed stores keep their error state for another retry.
    }
  }

  return <WakingNotice phase={phase} onRetry={() => void retry()} />
}
