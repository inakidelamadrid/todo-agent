import { Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useShortcut } from '@/lib/shortcut'
import { inboxApi } from './api/client'
import { QuickAdd, type QuickAddProps } from './components/QuickAdd'
import { quickAddError, toastFor } from './model/quickAdd'
import { useInboxStore } from './store/useInboxStore'

const viewInbox = { label: 'View', onClick: () => void (window.location.hash = '#inbox') }

/** The only stateful piece of Quick add: the responsive button, the `/` shortcut and the post. The dialog stays presentational. */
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
        className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-[#C3CDE8] outline-none transition-colors duration-200 hover:bg-white/5 hover:text-rail-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:fixed max-md:bottom-[max(1rem,env(safe-area-inset-bottom))] max-md:left-1/2 max-md:z-40 max-md:min-h-11 max-md:min-w-11 max-md:-translate-x-1/2 max-md:justify-center max-md:rounded-lg max-md:border max-md:border-white/25 max-md:bg-rail max-md:px-4 max-md:font-heading max-md:font-semibold max-md:uppercase max-md:tracking-[0.06em] max-md:text-rail-foreground max-md:shadow-md"
      >
        <Plus className="size-4" aria-hidden="true" />
        <span className="flex-1 text-left">Quick add</span>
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
