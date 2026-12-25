import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@xyflow/react/dist/style.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/topbar.css'
import './styles/gate.css'
import './styles/family.css'
import './styles/tree.css'
import './styles/members.css'
import './styles/modal.css'
import { App } from './App'

const container = document.getElementById('root')
if (!container) throw new Error('找不到应用挂载节点。')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
