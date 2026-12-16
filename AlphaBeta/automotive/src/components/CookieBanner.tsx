import { useState, useEffect } from 'react'
import { generated } from '../lib/document'
import { useRouter } from '../router'

export default function CookieBanner() {
  const [visible, setVisible] = useState(import.meta.env.SSR)
  const { navigate } = useRouter()

  const preferenceKey='cookie-consent.'+ (import.meta.env.SSR?'':location.pathname).replace(/[^/]*$/,'')
  useEffect(() => {
    let stored = null
    try { stored = localStorage.getItem(preferenceKey)||localStorage.getItem('cookie-consent.'+location.pathname) } catch { /* Storage is unavailable in the isolated canvas. */ }
    const timer=!stored?setTimeout(()=>setVisible(true),800):undefined
    const reopen=()=>{ clearTimeout(timer); setVisible(true) }
    window.addEventListener('ab-open-preferences',reopen)
    return ()=>{clearTimeout(timer);window.removeEventListener('ab-open-preferences',reopen)}
  }, [])

  const accept = () => {
    try { localStorage.setItem(preferenceKey, 'accepted') } catch { /* Use the in-memory choice. */ }
    setVisible(false)
  }

  const reject = () => {
    try { localStorage.setItem(preferenceKey, 'rejected') } catch { /* Use the in-memory choice. */ }
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Informativa cookie"
      className="fixed bottom-0 left-0 right-0 z-50 bg-ink border-t-2 border-accent"
    >
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-4 flex flex-col lg:flex-row items-center gap-4">
        <p className="text-white/80 text-sm leading-relaxed flex-1 text-center lg:text-left">
          {generated ? 'Puoi salvare la tua preferenza su questo dispositivo.' : <>Questo sito utilizza cookie tecnici e, previo consenso, cookie analitici di terze parti — come previsto dal{' '}
          <span className="text-white/60">Garante per la protezione dei dati personali</span>.{' '}
          <button
            data-static-href={import.meta.env.SSR ? './legal.html' : undefined} onClick={() => navigate('legal')}
            className="text-accent-ink underline underline-offset-2 hover:text-white transition-colors"
          >
            Informativa cookie
          </button></>}
        </p>
        <div className="flex gap-3 shrink-0">
          <button
            data-choice={import.meta.env.SSR?'rejected':undefined} onClick={reject}
            className="border border-white/30 text-white/70 px-5 py-2 text-xs font-medium tracking-widest uppercase hover:border-white hover:text-white transition-colors"
          >
            Rifiuta
          </button>
          <button
            data-choice={import.meta.env.SSR?'accepted':undefined} onClick={accept}
            className="bg-accent text-on-accent px-5 py-2 text-xs font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
          >
            Accetta
          </button>
        </div>
      </div>
    </div>
  )
}
