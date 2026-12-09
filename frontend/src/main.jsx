import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { wakeMlService } from './services/mlService'

// The ML service sleeps on a free server and takes several seconds to wake: start it now,
// while the visitor is still on the home or sign-in page, so it is ready by the dashboard
wakeMlService()

// When a new version's service worker takes over a page that an older one was serving, reload
// once, so nobody keeps running the old app (and its old features) after a deploy
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return
    reloaded = true
    window.location.reload()
  })
  // Look for a new version whenever the app comes back to the foreground, not only on navigation
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => {})
    }
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
