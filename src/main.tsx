// import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BrowserRouter } from 'react-router'
import recordings from './voice/recorded.json'
import { setRecordings } from './voice/recorded'

// the sentences of the lessons that are recorded ahead, in public/voice
setRecordings(recordings)

createRoot(document.getElementById('root')!).render(
  // <StrictMode>
  <BrowserRouter>
    <App />
  </BrowserRouter>
  // </StrictMode>,
)
