import { Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useShortcut } from '@/lib/shortcut'
import { inboxApi } from './api/client'
import { QuickAdd, type QuickAddProps } from './components/QuickAdd'
import { quickAddError, toastFor } from './model/quickAdd'
import { useInboxStore } from './store/useInboxStore'

const viewInbox = { label: 'View', onClick: () => void (window.location.hash = '#inbox') }

/** The only stateful piece of Quick add: the rail button, the `/` shortcut and the post. The dialog stays presentational. */
export const QuickAddContainer = () => {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<QuickAddProps['status']>('idle')
  const [errorMessage, setErrorMessage] = useState<string>()

  const show = () => setOpen(true)
  useShortcut('/', show)

  const submit = async () => {
    setStatus('sending')
    try {
      const items = await inboxApi.postDump(value)
      setOpen(false)
      setValue('')
      setStatus('idle')
      toast(toastFor(items), { action: viewInbox })
      if (useInboxStore.getState().status !== 'idle') void useInboxStore.getState().load()
    } catch (e) {
      setErrorMessage(quickAddError(e))
      setStatus('error')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-keyshortcuts="/"
        className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#C3CDE8] outline-none transition-colors duration-200 hover:bg-white/5 hover:text-rail-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 max-sm:min-w-11 max-sm:justify-center"
      >
        <Plus className="size-4" aria-hidden="true" />
        <span className="flex-1 text-left max-sm:sr-only">Quick add</span>
        <kbd className="rounded border border-white/20 px-1.5 font-mono text-xs text-[#A9B6DA] max-md:hidden">/</kbd>
      </button>
      <QuickAdd
        open={open}
        value={value}
        status={status}
        errorMessage={errorMessage}
        onChange={setValue}
        onSubmit={() => void submit()}
        onOpenChange={(next) => {
          if (status === 'sending') return
          setOpen(next)
          if (!next && status === 'error') setStatus('idle')
        }}
      />
    </>
  )
}
