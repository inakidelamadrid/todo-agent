import { AppShell } from '@/components/AppShell'
import { Toaster } from '@/components/ui/sonner'
import { AccountControl } from '@/features/auth/AccountControl'
import { AuthGate } from '@/features/auth/AuthGate'
import { isAdmin } from '@/features/auth/session'
import { useSessionStore } from '@/features/auth/useSessionStore'
import { QuickAddContainer } from '@/features/inbox/QuickAddContainer'
import { WakingNoticeContainer } from '@/features/wake/WakingNoticeContainer'
import { RailStatus } from '@/features/bills/components/RailStatus'
import { useHashScreen, visibleNav } from '@/lib/screen'
import { useShortcut } from '@/lib/shortcut'
import { screens } from '@/screens'

const openWhatNow = () => void (window.location.hash = '#now')

const SignedInApp = () => {
  useShortcut('n', openWhatNow)
  const admin = useSessionStore((s) => isAdmin(s.me))
  const ctx = { isAdmin: admin, isDev: import.meta.env.DEV }
  const screen = useHashScreen(screens, ctx)

  return (
    <AppShell items={visibleNav(screens, ctx, screen.id)} status={<RailStatus />} actions={<QuickAddContainer />} account={<AccountControl />}>
      {screen.render()}
    </AppShell>
  )
}

const App = () => (
  <>
    <AuthGate>
      <SignedInApp />
    </AuthGate>
    <WakingNoticeContainer />
    <Toaster
      position="bottom-center"
      className="max-md:[--offset-bottom:calc(5rem+env(safe-area-inset-bottom))]! max-md:[--mobile-offset-bottom:calc(5rem+env(safe-area-inset-bottom))]!"
    />
  </>
)

export default App
