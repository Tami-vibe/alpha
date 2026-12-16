import SectionEyebrow from '../components/SectionEyebrow'
import {studio} from '../lib/document'
import { useEffect, useState, useRef } from 'react'
import { CheckFat as CheckIcon } from '@phosphor-icons/react'
import { generated, site } from '../lib/document'
import { SERVICES, SHOP } from '../data/shop'
import { useRouter } from '../router'
import { clearLeadDraft, commitLeadIntent, readLeadDraft } from '../lib/leadIntent'

interface FormData {
  name: string
  phone: string
  email: string
  brand: string
  model: string
  year: string
  km: string
  service: string
  description: string
  contact: 'phone' | 'email'
}

const INITIAL: FormData = {
  name: '', phone: '', email: '', brand: '', model: '',
  year: '', km: '', service: '', description: '', contact: 'phone',
}

const Field = ({ label, id, error, required = true, children }: {
  label: string; id: string; error?: string; required?: boolean; children: React.ReactNode
}) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium text-ink mb-2">
      {label}{required && <span className="text-alert ml-1">*</span>}
    </label>
    {children}
    {error && <p className="text-alert text-xs mt-1">{error}</p>}
  </div>
)

export default function Estimate() {
  const { params } = useRouter()
  const [form, setForm] = useState<FormData>(INITIAL)
  const [submitted, setSubmitted] = useState(import.meta.env.SSR && params.receipt==='yes')
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({})
  const [consent,setConsent] = useState(false)
  const [pending,setPending] = useState(false)
  const [deliveryError,setDeliveryError] = useState('')
  const attempt=useRef({body:'',id:''})
  const destination=site.requestEndpoint
  const [source, setSource] = useState('estimate')

  useEffect(() => {
    const draft = readLeadDraft()
    const service = params.service || draft?.service || ''
    const phone = params.phone || draft?.phone || ''
    if (draft?.source) setSource(draft.source)
    else if (params.service || params.phone) setSource('contact')
    const [year, month, day] = /^\d{4}-\d{2}-\d{2}$/.test(params.day || '') ? params.day.split('-') : []
    const wanted = day ? 'Giorno preferito: ' + day + '/' + month + '/' + year + (['mattina', 'pomeriggio'].includes(params.slot) ? ', ' + params.slot : '') + '.' : ''
    if (!service && !phone && !wanted) return
    setForm((f) => ({
      ...f,
      service: service || f.service,
      phone: phone || f.phone,
      description: f.description || wanted,
    }))
  }, [params.service, params.phone, params.day, params.slot])

  const set = (k: keyof FormData, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const validate = (): boolean => {
    const e: Partial<Record<keyof FormData, string>> = {}
    if (!form.name.trim()) e.name = 'Campo obbligatorio'
    if (form.contact==='email' && !form.email.trim()) e.email = 'Inserisci una email'
    if (!form.phone.trim()) e.phone = 'Campo obbligatorio'
    if (!form.brand.trim()) e.brand = 'Campo obbligatorio'
    if (!form.model.trim()) e.model = 'Campo obbligatorio'
    if (!form.service) e.service = 'Seleziona un servizio'
    if (!form.description.trim()) e.description = 'Descrivi il problema'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    if (destination) {
      if (!consent || pending) return
      setDeliveryError('')
      const description=[form.service, form.brand, form.model, form.year, form.km, form.description, 'Contatto: '+form.contact].filter(Boolean).join(' · ')
      const payload={version:1,name:form.name.trim(),phone:form.phone.trim(),email:form.email.trim(),description,consent}
      const body=JSON.stringify(payload)
      if(attempt.current.body!==body)attempt.current={body,id:crypto.randomUUID()}
      setPending(true)
      try {
        const r=await fetch(destination,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,requestId:attempt.current.id}),signal:AbortSignal.timeout(10000)})
        if(!r.ok)throw Error(r.status===422?'Verifica nome, telefono, email e descrizione.':'Ricezione non confermata. Riprova.')
        const receipt=await r.json()
        if(receipt.state!=='received-by-test-sink'||receipt.requestId!==attempt.current.id)throw Error('Ricezione non confermata. Riprova.')
        setSubmitted(true)
      } catch(e) {setDeliveryError(e instanceof Error && e.message.includes('.')?e.message:'Ricezione non confermata. Riprova.')}
      finally {setPending(false)}
      return
    }
    const stored=commitLeadIntent({
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || undefined,
      brand: form.brand.trim(),
      model: form.model.trim(),
      year: form.year.trim() || undefined,
      km: form.km.trim() || undefined,
      service: form.service,
      description: form.description.trim(),
      contact: form.contact,
      shopPiva: SHOP.piva,
      shopCity: SHOP.city,
      shopName: SHOP.name,
      source,
    })
    if(!stored){setDeliveryError("Il browser non ha salvato la scheda. I dati sono ancora nel modulo.");return}
    setSubmitted(true)
  }

  const reset = () => {
    attempt.current={body:'',id:''};setConsent(false);setDeliveryError('')
    clearLeadDraft()
    setForm(INITIAL)
    setSource('estimate')
    setSubmitted(false)
  }

  const inputCls = (err?: string) =>
    `w-full border ${err ? 'border-alert' : 'border-border'} bg-surface px-4 py-3 text-sm text-ink focus:outline-none focus:border-accent transition-colors`

  const ResultHeading=studio?'h2':'h1'
  const shopEmail = typeof (SHOP as { email?: string }).email === 'string' ? (SHOP as { email?: string }).email!.trim() : ''
  const serviceLabel = SERVICES.find((s) => s.id === form.service)?.name || form.service
  const mailtoShop = !destination && shopEmail
    ? `mailto:${shopEmail}?subject=${encodeURIComponent('Richiesta preventivo · ' + serviceLabel)}&body=${encodeURIComponent(['Nome: ' + form.name.trim(), 'Telefono: ' + form.phone.trim(), form.email.trim() ? 'Email: ' + form.email.trim() : '', 'Servizio: ' + serviceLabel, 'Veicolo: ' + [form.brand, form.model, form.year].filter(Boolean).join(' '), '', form.description.trim()].filter(Boolean).join('\n'))}`
    : ''
  if (submitted) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-24 flex flex-col items-center text-center">
        <div className="w-16 h-16 bg-accent flex items-center justify-center mb-6">
          <CheckIcon size={28} weight="duotone" className="text-on-accent" />
        </div>
        <ResultHeading className="font-display text-4xl text-ink mb-3">{destination?'Ricevuta nel registro di prova':'Richiesta salvata'}</ResultHeading>
        <p className="text-muted max-w-md leading-relaxed">
          {destination?'Verifica locale completata. Nessun invio all’officina.':'I dettagli sono salvati in questa scheda. Nessun invio all’officina.'} {SHOP.phone && <>Per richiedere il preventivo, contatta l’officina al <a className="underline" href={`tel:${SHOP.phone}`}>{SHOP.phoneDisplay}</a>.</>}
        </p>
        {mailtoShop && <p className="text-muted max-w-md mt-4 leading-relaxed">
          <a className="underline" href={mailtoShop}>Apri un’email all’officina</a> con un riepilogo della scheda (il messaggio parte solo se lo invii tu).
        </p>}
        <button
          data-static-href={import.meta.env.SSR?'./estimate.html':undefined} onClick={reset}
          className="mt-8 border border-ink text-ink px-8 py-3 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
        >
          Nuova richiesta
        </button>
      </div>
    )
  }

  return (
    <>
      {!studio&&<div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Senza impegno</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">{generated ? 'Richiedi un preventivo' : 'Preventivo gratuito'}</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            {destination?'Modulo di prova. Usa solo dati di esempio.':'Invio non disponibile. Puoi preparare una scheda in questo browser.'}
          </p>
        </div>
      </div>}
      <div className={studio?"max-w-3xl mx-auto px-5 py-12":"max-w-screen-xl mx-auto px-4 lg:px-8 py-16"}>
        {studio&&<p className="mb-6">{destination?'Modulo di prova. Usa solo dati di esempio.':'Invio non disponibile. Puoi preparare una scheda in questo browser.'}</p>}
        <form data-static-estimate={import.meta.env.SSR?'':undefined} data-endpoint={import.meta.env.SSR?destination:undefined} onSubmit={submit} noValidate className="max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-8">
            <Field label="Nome e cognome" id="name" error={errors.name}>
              <input
                id="name" type="text" autoComplete="name" value={form.name}
                onChange={(e) => set('name', e.target.value)}
                className={inputCls(errors.name)}
              />
            </Field>
            <Field label="Telefono" id="phone" error={errors.phone}>
              <input
                id="phone" type="tel" autoComplete="tel" value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                className={inputCls(errors.phone)}
              />
            </Field>
            <Field label="Email" id="email" error={errors.email} required={false}>
              <input
                id="email" type="email" autoComplete="email" value={form.email}
                onChange={(e) => set('email', e.target.value)}
                className={inputCls(errors.email)}
              />
            </Field>
            <div />

            <Field label="Marca" id="brand" error={errors.brand}>
              <input
                id="brand" type="text" placeholder="es. FIAT" value={form.brand}
                onChange={(e) => set('brand', e.target.value)}
                className={inputCls(errors.brand)}
              />
            </Field>
            <Field label="Modello" id="model" error={errors.model}>
              <input
                id="model" type="text" placeholder="es. Panda 1.2" value={form.model}
                onChange={(e) => set('model', e.target.value)}
                className={inputCls(errors.model)}
              />
            </Field>
            <Field label="Anno immatricolazione" id="year" required={false}>
              <input
                id="year" type="text" placeholder="es. 2018" value={form.year}
                onChange={(e) => set('year', e.target.value)}
                className={inputCls()}
              />
            </Field>
            <Field label="Chilometri attuali" id="km" required={false}>
              <input
                id="km" type="text" placeholder="es. 85000" value={form.km}
                onChange={(e) => set('km', e.target.value)}
                className={inputCls()}
              />
            </Field>
          </div>

          <div className="mb-6">
            <Field label="Servizio richiesto" id="service" error={errors.service}>
              <select
                id="service" value={form.service}
                onChange={(e) => set('service', e.target.value)}
                className={inputCls(errors.service)}
              >
                <option value="">Seleziona un servizio…</option>
                {SERVICES.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
                <option value="altro">Altro / non so</option>
              </select>
            </Field>
          </div>

          <div className="mb-6">
            <Field label="Descrivi il problema o l'intervento" id="description" error={errors.description}>
              <textarea
                id="description" rows={5} value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="Descrivi cosa hai notato, da quando, eventuali rumori o spie accese…"
                className={`${inputCls(errors.description)} resize-none`}
              />
            </Field>
          </div>

          <div className="mb-10">
            <p className="text-sm font-medium text-ink mb-3">Preferisci essere contattato via<span className="text-alert ml-1">*</span></p>
            <div className="flex gap-6">
              {([['phone', 'Telefono'], ['email', 'Email']] as const).map(([val, lbl]) => (
                <label key={val} className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="radio" name="contact" value={val}
                    checked={form.contact === val}
                    onChange={() => set('contact', val)}
                    className="accent-accent"
                  />
                  {lbl}
                </label>
              ))}
            </div>
          </div>

          {destination && <label className="block mb-4"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /> Autorizzo la registrazione dei dati di esempio nel registro di prova.</label>}
          {deliveryError && <p role="alert">{deliveryError}</p>}
          <button
            disabled={pending || (!!destination && !consent)}
            type="submit"
            className="bg-accent text-on-accent px-10 py-4 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
          >
            {destination?(pending?'Invio…':'Invia al registro di prova'):'Salva la scheda'}
          </button>
          <p className="text-xs text-muted mt-4">
            {destination?'La richiesta viene conservata solo nel registro di prova.':'La scheda resta in questo browser. Per concordare un intervento occorre contattare l’officina.'}
          </p>
        </form>
      </div>
    </>
  )
}
