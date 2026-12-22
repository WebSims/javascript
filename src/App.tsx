import React, { Suspense, lazy } from 'react'
import { Routes, Route, useLocation } from 'react-router'
import MainLayout from './layouts/MainLayout'
import { Spinner } from './components/ui/spinner'
import LostPage from './containers/lost/LostPage'
import PageGuard from './containers/broken/PageGuard'

// The playground brings the engine and its parser, the biggest part of the app. The page of
// lessons does not need them, so they are a download of their own. The HTML asks for the files
// of the page its address names at once (see preloadPages in vite.config.ts).
const SimulatorPage = lazy(() => import('./containers/simulator/SimulatorPage'))

// A page that shows every part of the code on its own, together, and across its steps.
const PartsPage = lazy(() => import('./containers/parts/PartsPage'))
// The beginner path: the list of lessons, and one lesson on the run view.
const LearnPage = lazy(() => import('./containers/learn/LearnPage'))
const LessonPage = lazy(() => import('./containers/learn/LessonPage'))
const PracticePage = lazy(() => import('./containers/learn/PracticePage'))
const PuzzlePage = lazy(() => import('./containers/learn/PuzzlePage'))
const BugPage = lazy(() => import('./containers/learn/BugPage'))
const ProjectPage = lazy(() => import('./containers/learn/ProjectPage'))
const ReadPage = lazy(() => import('./containers/learn/ReadPage'))
const WordsPage = lazy(() => import('./containers/learn/WordsPage'))
const NextPage = lazy(() => import('./containers/learn/NextPage'))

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

// While a page of the lessons downloads, the header is there too. It has no Run button: the
// lessons bring their own buttons.
const LessonsWrapper = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={
    <MainLayout headerActions={<></>}>
      <div role='status' className='flex h-full items-center justify-center gap-2 bg-slate-100 text-slate-500'>
        <Spinner />
        Loading the lessons…
      </div>
    </MainLayout>
  }>
    {children}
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
    element: <LessonsWrapper><LearnPage /></LessonsWrapper>
  },
  {
    path: "/learn/practice",
    element: <LessonsWrapper><PracticePage /></LessonsWrapper>
  },
  {
    path: "/learn/next",
    element: <LessonsWrapper><NextPage /></LessonsWrapper>
  },
  {
    path: "/learn/words",
    element: <LessonsWrapper><WordsPage /></LessonsWrapper>
  },
  {
    path: "/learn/read/:unitId",
    element: <LessonsWrapper><ReadPage /></LessonsWrapper>
  },
  {
    path: "/learn/puzzle/:unitId",
    element: <LessonsWrapper><PuzzlePage /></LessonsWrapper>
  },
  {
    path: "/learn/bug/:unitId",
    element: <LessonsWrapper><BugPage /></LessonsWrapper>
  },
  {
    path: "/learn/project/:unitId",
    element: <LessonsWrapper><ProjectPage /></LessonsWrapper>
  },
  {
    path: "/learn/:lessonId",
    element: <LessonsWrapper><LessonPage /></LessonsWrapper>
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
