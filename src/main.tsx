import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './ui/App'
import './ui/ui-tokens.css'
import './ui/styles.css'
import './motion/tokens.css'
import { installMotionTokens } from './motion/tokens'

installMotionTokens(document.documentElement)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
