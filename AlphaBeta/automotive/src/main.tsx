import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { flushSync } from 'react-dom'
import { applyDocument } from './lib/document'
import { refreshShop } from './data/shop'
import './index.css'

const root=ReactDOM.createRoot(document.getElementById('root')!)
let version=0
function render(){root.render(<React.StrictMode><App version={version}/></React.StrictMode>)}
render()
if(document.querySelector('[name=canvas-page]')){
  document.addEventListener('ab-update-canvas',event=>{
    applyDocument((event as CustomEvent).detail)
    refreshShop();version++;flushSync(render)
  })
  document.documentElement.dataset.liveCanvas='ready'
}
