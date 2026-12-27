import { toast } from 'sonner'
import { EMPTY_ANSWER, serializeAnswer, type NowAnswer } from '../model/lastAnswer'
import { useLastNowAnswer } from '../useLastNowAnswer'
import { NowQuestions } from './NowQuestions'

const preview = (answer: NowAnswer) => toast(`Would ask with ${serializeAnswer(answer)}`)

/** Dev screen for `#dev-now`. FE-048 removes it. */
export const NowQuestionsPreview = () => {
  const [answer, remember] = useLastNowAnswer()
  return (
    <div className="mx-auto max-w-xl px-4 py-10 md:px-8">
      <NowQuestions value={answer} onChange={remember} onAsk={() => preview(answer)} onSkip={() => preview(EMPTY_ANSWER)} />
    </div>
  )
}
