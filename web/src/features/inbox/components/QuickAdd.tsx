import { Loader2 } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { canSubmit, counterText, isSubmitKey, RAW_TEXT_MAX, submitModifier } from '../model/quickAdd'

export interface QuickAddProps {
  readonly open: boolean
  readonly value: string
  readonly status: 'idle' | 'sending' | 'error'
  readonly errorMessage?: string
  readonly onChange: (value: string) => void
  readonly onSubmit: () => void
  readonly onOpenChange: (open: boolean) => void
}

const modifier = submitModifier(typeof navigator === 'undefined' ? '' : navigator.platform)

/** Calm capture dialog: the text stays in the parent, so Esc never loses it. */
export const QuickAdd = ({ open, value, status, errorMessage, onChange, onSubmit, onOpenChange }: QuickAddProps) => {
  const field = useRef<HTMLTextAreaElement>(null)
  const sending = status === 'sending'
  const counter = counterText(value)
  const ready = canSubmit(value) && !sending

  const submit = () => {
    if (ready) onSubmit()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent
        initialFocus={field}
        showCloseButton={false}
        className="top-[20vh] translate-y-0 gap-0 p-0 shadow-lg duration-150 sm:max-w-xl motion-reduce:animate-none"
      >
        <form
          className="flex flex-col"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
            <DialogTitle className="label-caps text-xs text-muted-foreground">Capture</DialogTitle>
            <DialogDescription className="sr-only">Write anything. It lands in your inbox to sort later.</DialogDescription>
            <Textarea
              ref={field}
              value={value}
              readOnly={sending || !open}
              maxLength={RAW_TEXT_MAX}
              placeholder="Anything on your mind. One thought or ten."
              aria-label="What’s on your mind"
              aria-invalid={status === 'error' || undefined}
              aria-describedby={status === 'error' ? 'quick-add-error' : undefined}
              onChange={(e) => onChange(e.target.value)}
              onFocus={(e) => e.currentTarget.setSelectionRange(value.length, value.length)}
              onKeyDown={(e) => {
                if (!isSubmitKey(e)) return
                e.preventDefault()
                submit()
              }}
              className={cn(
                'max-h-[calc(10lh+1.25rem)] min-h-[calc(3lh+1.25rem)] resize-none px-3 py-2.5 text-base leading-relaxed caret-primary md:text-base',
                sending && 'opacity-70',
              )}
            />
            {status === 'error' && (
              <p id="quick-add-error" role="alert" className="text-sm leading-relaxed text-destructive">
                {errorMessage ?? 'Couldn’t save that. Your text is still here; try again.'}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 rounded-b-xl border-t bg-muted/40 px-5 py-3">
            <p className="flex-1 text-xs text-muted-foreground">
              <kbd className="font-sans">{modifier}↵</kbd> to save · <kbd className="font-sans">Esc</kbd> to close
            </p>
            {counter && (
              <span className={cn('tabular text-xs', value.length >= RAW_TEXT_MAX ? 'text-foreground' : 'text-muted-foreground')} aria-live="polite">
                {counter}
              </span>
            )}
            <Button type="submit" disabled={!ready} aria-busy={sending || undefined} className="min-w-20 max-sm:h-11">
              {sending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
              {sending ? 'Saving' : 'Save'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
