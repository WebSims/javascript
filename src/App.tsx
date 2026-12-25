import { Suspense, lazy } from 'react'
import { Routes, Route, useLocation } from 'react-router'
import MainLayout from './layouts/MainLayout'
import { Spinner } from './components/ui/spinner'
import LostPage from './containers/lost/LostPage'
import PageGuard from './containers/broken/PageGuard'

// The playground brings the engine and its parser, the biggest part of the app. Every page is a
// download of its own, so the page for lost addresses does not wait for them. The HTML asks for
// the files of the page its address names at once (see preloadPages in vite.config.ts).
const SimulatorPage = lazy(() => import('./containers/simulator/SimulatorPage'))

// A page that shows every part of the code on its own, together, and across its steps.
const PartsPage = lazy(() => import('./containers/parts/PartsPage'))

// While the playground downloads, the header is there and the page says it is on its way.
const SimulatorWrapper = () => (
  <Suspense fallback={
    <MainLayout>
      <div role='status' className='flex h-full items-center justify-center gap-2 text-slate-500'>
        <Spinner />
        Loading the playground…
      </div>
    </MainLayout>
  }>
    <SimulatorPage />
  </Suspense>
)

const routes = [
  {
    path: "/",
    element: <SimulatorWrapper />
  },
  {
    path: "/examples/:exampleId",
    element: <SimulatorWrapper />
  },
  {
    path: "/parts",
    element: <Suspense fallback={null}><PartsPage /></Suspense>
  },
  // Add more routes here as needed, with or without providers
  {
    // every other address: without this the screen stayed empty
    path: "*",
    element: <LostPage />
  },
]

function App() {
  const { pathname } = useLocation()

  return (
    <PageGuard place={pathname}>
      <Routes>
        {routes.map(({ path, element }, idx) => (
          <Route key={idx} path={path} element={element} />
        ))}
      </Routes>
    </PageGuard>
  )
}

export default App
