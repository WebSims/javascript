import { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router'
import MainLayout from './layouts/MainLayout'
import { Spinner } from './components/ui/spinner'

// The playground brings the engine and its parser, the biggest part of the app. The page of
// lessons does not need them, so they are a download of their own. On the playground's own
// addresses the HTML asks for those files at once (see preloadPlayground in vite.config.ts).
const SimulatorPage = lazy(() => import('./containers/simulator/SimulatorPage'))

// A page that shows every part of the code on its own, together, and across its steps.
const PartsPage = lazy(() => import('./containers/parts/PartsPage'))
// The beginner path: the list of lessons, and one lesson on the run view.
const LearnPage = lazy(() => import('./containers/learn/LearnPage'))
const LessonPage = lazy(() => import('./containers/learn/LessonPage'))
const PracticePage = lazy(() => import('./containers/learn/PracticePage'))
const PuzzlePage = lazy(() => import('./containers/learn/PuzzlePage'))
const BugPage = lazy(() => import('./containers/learn/BugPage'))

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
  {
    path: "/learn",
    element: <Suspense fallback={null}><LearnPage /></Suspense>
  },
  {
    path: "/learn/practice",
    element: <Suspense fallback={null}><PracticePage /></Suspense>
  },
  {
    path: "/learn/puzzle/:unitId",
    element: <Suspense fallback={null}><PuzzlePage /></Suspense>
  },
  {
    path: "/learn/bug/:unitId",
    element: <Suspense fallback={null}><BugPage /></Suspense>
  },
  {
    path: "/learn/:lessonId",
    element: <Suspense fallback={null}><LessonPage /></Suspense>
  },
  // Add more routes here as needed, with or without providers
]

function App() {
  return (
    <Routes>
      {routes.map(({ path, element }, idx) => (
        <Route key={idx} path={path} element={element} />
      ))}
    </Routes>
  )
}

export default App
