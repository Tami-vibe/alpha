import { generated } from '../lib/document'
import { SHOP, isShopOpen } from '../data/shop'
import lobbyOfficina from '../assets/photos/lobby-officina.jpg'

export default function HoursNAP() {
  const open = isShopOpen()

  return (
    <section
      className="bg-surface border-b border-border w-full"
      aria-label="Orari e contatti"
    >
      {/* 4-cell grid — flush edge to edge, no max-width */}
      <div className="grid grid-cols-1 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">

        {/* Cell 1 — facade photo + address */}
        <div className="relative overflow-hidden" style={{ minHeight: 220 }}>
          <img
            src={lobbyOfficina}
            alt={generated ? "Immagine illustrativa di officina" : "Sede AutoRepair — ingresso officina"}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-ink/50" aria-hidden />
          <div
            className="relative z-10 flex flex-col justify-end h-full p-6 lg:p-8"
            style={{ minHeight: 220 }}
          >
            <p className="text-white font-display text-xl leading-snug">
              {SHOP.address}
            </p>
            <p className="text-white/70 text-base font-normal mt-0.5">
              {SHOP.cap} {SHOP.city} ({SHOP.province})
            </p>
          </div>
        </div>

        {/* Cell 2 — Ragione sociale + P.IVA */}
        <div className="flex flex-col justify-center gap-1 p-6 lg:p-8">
          <p className="text-xs font-medium tracking-widest uppercase text-muted mb-1">
            Ragione sociale
          </p>
          <p className="font-display text-base text-ink">{SHOP.legalName || (generated ? '' : SHOP.name) || 'Da confermare'}</p>
          <p className="text-base text-muted">{SHOP.piva || 'P.IVA da confermare'}</p>
        </div>

        {/* Cell 3 — Telefono */}
        <div className="flex flex-col justify-center gap-1 p-6 lg:p-8">
          <p className="text-xs font-medium tracking-widest uppercase text-muted mb-1">
            Telefono
          </p>
          <a
            href={`tel:${SHOP.phone}`}
            className="font-display text-base text-ink hover:text-accent-ink transition-colors"
          >
            {SHOP.phoneDisplay || 'Da confermare'}
          </a>
          <span
            className={`text-xs font-medium tracking-wide px-2 py-0.5 self-start mt-1 ${
              open ? 'bg-green-50 text-green-700' : 'bg-alert/10 text-alert'
            }`}
          >
            {open===null ? 'Orari da confermare' : open ? '● Aperto ora' : '● Chiuso ora'}
          </span>
        </div>

        {/* Cell 4 — Orari */}
        <div className="flex flex-col justify-center p-6 lg:p-8">
          <p className="text-xs font-medium tracking-widest uppercase text-muted mb-3">
            Orari
          </p>
          <table className="w-full">
            <tbody>
              {SHOP.hours.map((h) => (
                <tr key={h.day} className="border-b border-border last:border-0">
                  <td className="py-1.5 text-ink font-medium text-base">{h.day}</td>
                  <td className="py-1.5 text-right text-base">
                    {h.closed
                      ? <span className="text-muted">Chiuso</span>
                      : <span className="text-ink">{h.open}–{h.close}</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>
    </section>
  )
}
