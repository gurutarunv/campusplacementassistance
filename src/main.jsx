import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Older versions kept user passwords in plain text in localStorage for an "offline login".
// That feature is removed; wipe any leftovers from returning visitors' browsers.
localStorage.removeItem('user_db')
localStorage.removeItem('local_registered_users')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
