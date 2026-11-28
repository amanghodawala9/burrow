import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/newsreader/wght.css'
import '@/index.css'
import '@/styles/feed.css'
import App from '@/App'
import { AppProvider } from '@/lib/app-state'
import { LemmyError } from '@/lib/lemmy'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 45_000,
      refetchOnWindowFocus: false,
      retry: (attempt, error) => attempt < 1 && !(error instanceof LemmyError),
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <HashRouter>
      <AppProvider><App /></AppProvider>
    </HashRouter>
  </QueryClientProvider>,
)
