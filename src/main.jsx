import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import '@/hudby-visual-system.css'
import '@/hudby-overlay-system.css'

// Canonicalize the old team-scoped production alias before Supabase initializes.
// This preserves magic-link query/hash parameters while ensuring auth storage,
// which is origin-scoped, always lives on the stable project domain.
const LEGACY_PRODUCTION_HOST = 'project-z6dxc-1453443bcltd-5981s-projects.vercel.app'
if (window.location.hostname === LEGACY_PRODUCTION_HOST) {
  const canonicalUrl = new URL(window.location.href)
  canonicalUrl.protocol = 'https:'
  canonicalUrl.hostname = 'project-z6dxc.vercel.app'
  canonicalUrl.port = ''
  window.location.replace(canonicalUrl.toString())
} else {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <App />
  )
}
