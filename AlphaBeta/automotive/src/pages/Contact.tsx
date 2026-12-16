import SectionEyebrow from '../components/SectionEyebrow'
import { useState } from 'react'
import { Phone, CalendarBlank, Warning, MapPin } from '@phosphor-icons/react'
import { SHOP, isShopOpen, SERVICES } from '../data/shop'
import MapSection from '../components/MapSection'
import { useRouter } from '../router'
import { saveLeadDraft } from '../lib/leadIntent'

const CARD = 'border border-border bg-surface p-6 lg:p-8 flex flex-col'

function Emergenza() {
  const {navigate}=useRouter()
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <Warning size={15} weight="duotone" className="text-alert" />
        <span className="text-[10px] font-semibold tracking-[0.2em] uppercase text-alert">Emergenza</span>
      </div>
      <h3 className="font-display text-2xl text-ink mb-1">Hai bisogno subito di aiuto?</h3>
      <p className="text-muted text-sm mb-6">Chiama l’officina o descrivi il problema nel modulo di preventivo.</p>
      <div className="mt-auto flex flex-col gap-3">
        <a
          href={`tel:${SHOP.phone}`}
          className="flex items-center justify-center gap-2 bg-ink text-white px-6 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink/85 transition-colors"
        >
          <Phone size={17} weight="duotone" />
          <span>Chiama ora</span>
        </a>
        <a
          href="./estimate.html"
          onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();navigate('estimate')}}}
          className="flex items-center justify-center gap-2 bg-accent text-on-accent px-6 py-4 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
        >
          <span>Richiedi un preventivo</span>
        </a>
      </div>
    </div>
  )
}

function Prenota() {
  const { navigate } = useRouter()
  const [service, setService] = useState('')
  const [phone, setPhone] = useState('')
  const [errors, setErrors] = useState<{ service?: string; phone?: string }>({})

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const err: { service?: string; phone?: string } = {}
    if (!service) err.service = 'Seleziona un servizio'
    if (!phone.trim()) err.phone = 'Inserisci il tuo numero'
    setErrors(err)
    if (Object.keys(err).length) return
    saveLeadDraft({ service, phone: phone.trim(), source: 'contact' })
    navigate('estimate', { service, phone: phone.trim() })
  }

  const inputCls = (err?: string) =>
    `w-full border ${err ? 'border-alert' : 'border-border'} bg-white px-4 py-2.5 text-sm text-ink focus:outline-none focus:border-accent transition-colors`

  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <CalendarBlank size={15} weight="duotone" className="text-accent-ink" />
        <span className="text-[10px] font-semibold tracking-[0.2em] uppercase text-accent-ink">Prenota / Preventivo</span>
      </div>
      <h3 className="font-display text-2xl text-ink mb-1">Richiedi un appuntamento</h3>
      <p className="text-muted text-sm mb-6">Scegli il servizio e indica un numero a cui possiamo contattarti.</p>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4 mt-auto">
        <div>
          <label htmlFor="b-service" className="block text-xs font-medium text-ink mb-1.5">
            Servizio <span className="text-alert">*</span>
          </label>
          <select
            id="b-service"
            value={service}
            onChange={(e) => setService(e.target.value)}
            className={inputCls(errors.service)}
          >
            <option value="">Seleziona un servizio…</option>
            {SERVICES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {s.short}
              </option>
            ))}
            <option value="altro">Altro / non so</option>
          </select>
          {errors.service && <p className="text-alert text-xs mt-1">{errors.service}</p>}
        </div>

        <div>
          <label htmlFor="b-phone" className="block text-xs font-medium text-ink mb-1.5">
            Telefono <span className="text-alert">*</span>
          </label>
          <input
            id="b-phone"
            type="tel"
            placeholder="es. 333 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputCls(errors.phone)}
          />
          {errors.phone && <p className="text-alert text-xs mt-1">{errors.phone}</p>}
        </div>

        <button
          type="submit"
          className="flex items-center justify-center gap-2 bg-accent text-on-accent px-8 py-3.5 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
        >
          <span>Continua preventivo</span>
        </button>
      </form>
    </div>
  )
}

function DoveTrovarci() {
  const open = isShopOpen()
  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <MapPin size={15} weight="duotone" className="text-ink" />
        <span className="text-[10px] font-semibold tracking-[0.2em] uppercase text-muted">Dove trovarci</span>
      </div>
      <h3 className="font-display text-2xl text-ink mb-1">Dove e quando trovarci</h3>
      <p className="text-muted text-sm mb-6">Siamo a {SHOP.city}.</p>

      <dl className="flex flex-col gap-4 text-sm mt-auto">
        <div className="flex gap-3">
          <dt className="w-20 text-muted shrink-0 font-medium">Indirizzo</dt>
          <dd className="text-ink leading-snug">
            {SHOP.address}
            <br />
            {SHOP.cap} {SHOP.city} ({SHOP.province})
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-20 text-muted shrink-0 font-medium">Telefono</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <a href={`tel:${SHOP.phone}`} className="text-accent-ink hover:underline underline-offset-2">
              {SHOP.phoneDisplay}
            </a>
            <span className={`text-xs font-medium ${open ? 'text-green-700' : 'text-muted'}`}>
              {open===null ? 'Orari da confermare' : open ? '● Aperto' : '● Chiuso'}
            </span>
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-20 text-muted shrink-0 font-medium">Email</dt>
          <dd>
            <a href={`mailto:${SHOP.email}`} className="text-accent-ink hover:underline underline-offset-2 break-all">
              {SHOP.email}
            </a>
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-20 text-muted shrink-0 font-medium">Orari</dt>
          <dd className="text-ink leading-snug">
            {SHOP.hours.map((h) => (
              <div key={h.day}>
                <span className="font-medium">{h.day}</span>{' '}
                {h.closed ? 'Chiuso' : `${h.open}–${h.close}`}
              </div>
            ))}
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="w-20 text-muted shrink-0 font-medium">P.IVA</dt>
          <dd className="text-ink">{SHOP.piva}</dd>
        </div>
      </dl>
    </div>
  )
}

export default function Contact() {
  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Scrivici</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Contatti</h1>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <Emergenza />
          <Prenota />
          <DoveTrovarci />
        </div>
      </div>

      <MapSection />
    </>
  )
}
