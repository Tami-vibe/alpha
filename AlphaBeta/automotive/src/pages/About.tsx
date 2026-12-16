import SectionEyebrow from '../components/SectionEyebrow'
import { Eye, Medal, BookOpen, User } from '@phosphor-icons/react'
import controlloAutoOfficina from '../assets/photos/controllo-auto-officina.jpg'

const VALUES = [
  {
    icon: Eye,
    title: 'Trasparenza totale',
    body: "Preventivo scritto prima di ogni lavoro. Nessuna sorpresa in fattura. Se durante l'intervento emerge qualcosa di imprevisto, vi chiamiamo prima di procedere.",
  },
  {
    icon: Medal,
    title: 'Garanzia reale',
    body: 'Tutti i nostri lavori sono garantiti 12 mesi / 20.000 km. Non è una clausola di stile: in caso di problema torniamo sul veicolo senza costi aggiuntivi.',
  },
  {
    icon: BookOpen,
    title: 'Aggiornamento continuo',
    body: 'Partecipiamo ogni anno a corsi di aggiornamento tecnico su sistemi moderni: ADAS, sistemi ibridi, diagnosi avanzata. La formazione è parte del lavoro.',
  },
]

const TEAM = [
  { name: 'Marco Ferretti', role: 'Titolare & Meccanico Senior', since: 'dal 2008' },
  { name: 'Luca Bernardi', role: 'Diagnosi Elettronica', since: 'dal 2012' },
  { name: 'Andrea Sala', role: 'Meccanico', since: 'dal 2016' },
  { name: 'Giovanni Motta', role: 'Specialista Gomme', since: 'dal 2019' },
]

export default function About() {
  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">L'officina</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Chi siamo</h1>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24 items-start mb-16">
          <div>
            <p className="text-ink text-lg leading-relaxed mb-6">
              AutoRepair nasce a Milano nel 2008 come officina meccanica indipendente multimarca. Siamo una piccola squadra di meccanici professionisti che credono nella trasparenza, nel preventivo scritto e nella garanzia concreta sul lavoro.
            </p>
            <p className="text-muted leading-relaxed mb-6">
              In sedici anni abbiamo visto l'auto cambiare — dai motori a carburatore ai sistemi ibridi, dalle centraline analogiche alle reti CAN-bus. Continuiamo ad aggiornarci perché il cliente non deve pagare per la nostra impreparazione.
            </p>
            <p className="text-muted leading-relaxed">
              Non siamo una carrozzeria. Non siamo un salone di vendita. Siamo un'officina meccanica: il posto dove la tua auto viene riparata correttamente, al prezzo concordato, senza sorprese.
            </p>
          </div>

          <figure className="aspect-[4/3] bg-border overflow-hidden">
            <img
              src={controlloAutoOfficina}
              alt="Il team di AutoRepair al lavoro"
              className="w-full h-full object-cover"
            />
          </figure>
        </div>

        {/* Values */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-border mb-16">
          {VALUES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="bg-surface p-8 lg:p-10">
              <div className="w-10 h-10 border border-accent flex items-center justify-center mb-4">
                <Icon size={20} weight="duotone" className="text-accent-ink" />
              </div>
              <h2 className="font-display text-xl text-ink mb-3">{title}</h2>
              <p className="text-muted text-sm leading-relaxed">{body}</p>
            </div>
          ))}
        </div>

        {/* Team */}
        <div>
          <h2 className="font-display text-3xl text-ink mb-8">Il team</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-border">
            {TEAM.map((m) => (
              <div key={m.name} className="bg-surface p-6">
                <div className="w-12 h-12 bg-border mb-4 flex items-center justify-center">
                  <User size={24} weight="duotone" className="text-muted" />
                </div>
                <h3 className="font-medium text-ink">{m.name}</h3>
                <p className="text-muted text-sm">{m.role}</p>
                <p className="text-xs text-muted/60 mt-1">{m.since}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

    </>
  )
}
