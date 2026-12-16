import SectionEyebrow from '../components/SectionEyebrow'
import { Shield, Handshake } from '@phosphor-icons/react'
import { useRouter } from '../router'

export default function Insurance() {
  const { navigate } = useRouter()

  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Pratiche assicurative</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">RCA e CID/CAI</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            Vi assistiamo nelle pratiche assicurative per i danni meccanici conseguenti a incidenti. <strong className="text-ink">Non siamo una carrozzeria</strong> — ci occupiamo esclusivamente di danni meccanici, di trazione e di impianto.
          </p>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">

          {/* RCA */}
          <section aria-labelledby="rca-heading">
            <div className="w-12 h-12 bg-accent flex items-center justify-center mb-4">
              <Shield size={24} weight="duotone" className="text-on-accent" />
            </div>
            <h2 id="rca-heading" className="font-display text-3xl text-ink mb-4">
              RCA — Responsabilità Civile Auto
            </h2>
            <p className="text-muted leading-relaxed mb-4">
              La polizza RCA è obbligatoria per legge in Italia (D.Lgs. 209/2005). Copre i danni causati a terzi — persone e cose — in caso di incidente in cui il vostro veicolo è responsabile.
            </p>
            <p className="text-muted leading-relaxed mb-4">
              In caso di danno meccanico conseguente a un sinistro coperto da RCA (terzo responsabile), AutoRepair redige la perizia tecnica e coordina con il perito dell'assicurazione per garantire un risarcimento adeguato.
            </p>
            <ul className="flex flex-col gap-2 text-sm text-ink">
              {[
                'Perizia tecnica gratuita per danni meccanici',
                'Coordinamento con perito assicurativo',
                "Preventivo dettagliato per l'assicurazione",
                'Assistenza nella scelta dei ricambi idonei',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 bg-accent mt-1.5 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {/* CID/CAI */}
          <section aria-labelledby="cid-heading">
            <div className="w-12 h-12 bg-ink flex items-center justify-center mb-4">
              <Handshake size={24} weight="duotone" className="text-white" />
            </div>
            <h2 id="cid-heading" className="font-display text-3xl text-ink mb-4">
              CID/CAI — Constatazione Amichevole
            </h2>
            <p className="text-muted leading-relaxed mb-4">
              Il modulo CID (Constatazione Amichevole di Incidente), noto anche come CAI, è il modulo europeo da compilare con il conducente dell'altro veicolo coinvolto in un incidente.
            </p>
            <p className="text-muted leading-relaxed mb-4">
              Una corretta compilazione del CID accelera i tempi di liquidazione del sinistro. AutoRepair vi assiste nella redazione della dichiarazione per i danni meccanici e fornisce documentazione fotografica professionale del veicolo.
            </p>
            <div className="bg-alert/5 border border-alert/20 p-4 mb-4">
              <p className="text-sm text-ink">
                <strong>Attenzione:</strong> il CID riguarda i danni tra assicurazioni. Non attendete oltre 3 giorni per denunciare il sinistro alla vostra compagnia.
              </p>
            </div>
            <button
              data-static-href={import.meta.env.SSR ? './contact.html' : undefined} onClick={() => navigate('contact')}
              className="border border-ink text-ink px-6 py-3 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              Contattaci per assistenza
            </button>
          </section>
        </div>

        {/* Note */}
        <div className="mt-16 border-t border-border pt-10 max-w-2xl">
          <h3 className="font-display text-2xl text-ink mb-3">Non siamo una carrozzeria</h3>
          <p className="text-muted leading-relaxed">
            AutoRepair si occupa esclusivamente di meccanica, elettronica e impianti. Per riparazioni alla carrozzeria (lamiera, verniciatura, parabrezza) vi indirizzeremo verso partner certificati nella zona di Milano.
          </p>
        </div>
      </div>
    </>
  )
}
