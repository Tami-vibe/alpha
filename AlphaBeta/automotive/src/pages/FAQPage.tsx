import SectionEyebrow from '../components/SectionEyebrow'
import FAQAccordion from '../components/FAQAccordion'
import { useRouter } from '../router'

export default function FAQPage() {
  const { navigate } = useRouter()

  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Hai domande?</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Domande frequenti</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            Non trovi la risposta che cerchi?{' '}
            <button data-static-href={import.meta.env.SSR ? './contact.html' : undefined} onClick={() => navigate('contact')} className="text-accent-ink underline underline-offset-2">
              Contattaci direttamente.
            </button>
          </p>
        </div>
      </div>

      <FAQAccordion />

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 pb-16 lg:pb-24">
        <div className="border-t border-border pt-12 max-w-2xl">
          <p className="text-muted mb-4">Hai una domanda non in elenco?</p>
          <div className="flex gap-4">
            <button
              data-static-href={import.meta.env.SSR ? './contact.html' : undefined} onClick={() => navigate('contact')}
              className="bg-accent text-on-accent px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
            >
              Contattaci
            </button>
            <button
              data-static-href={import.meta.env.SSR ? './estimate.html' : undefined} onClick={() => navigate('estimate')}
              className="border border-ink text-ink px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              Richiedi preventivo
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
