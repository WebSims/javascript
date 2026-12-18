import { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router'
import SimulatorContainer from './containers/simulator/SimulatorContainer'
import { SimulatorProvider } from './contexts/SimulatorContext'
import { useModeToggle } from './hooks/useModeToggle'

// A page that shows every part of the code on its own, together, and across its steps.
const PartsPage = lazy(() => import('./containers/parts/PartsPage'))
// The beginner path: the list of lessons, and one lesson on the run view.
const LearnPage = lazy(() => import('./containers/learn/LearnPage'))
const LessonPage = lazy(() => import('./containers/learn/LessonPage'))

const SimulatorWrapper = () => {
  const { currentMode } = useModeToggle()

  return (
    <SimulatorProvider mode={currentMode}>
      <SimulatorContainer />
    </SimulatorProvider>
  )
}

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
