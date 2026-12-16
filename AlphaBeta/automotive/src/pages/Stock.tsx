import SectionEyebrow from '../components/SectionEyebrow'
import { ButtonIcon } from '../components/ServiceSection'

const FILLED = true

const CARS = [
  {
    img: import.meta.env.SSR ? './assets/stock-1541899481282-d53bffe3c35d.jpg' : 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?w=800&h=450&fit=crop&auto=format',
    model: 'Golf 1.5 TSI Life',
    price: '18.900',
    year: '2021',
    km: '48.200 km',
    fuel: 'Benzina',
    color: 'Bianco',
  },
  {
    img: import.meta.env.SSR ? './assets/stock-1609521263047-f8f205293f24.jpg' : 'https://images.unsplash.com/photo-1609521263047-f8f205293f24?w=800&h=450&fit=crop&auto=format',
    model: 'Panda 1.0 Hybrid',
    price: '13.400',
    year: '2022',
    km: '31.500 km',
    fuel: 'Ibrido',
    color: 'Grigio',
  },
  {
    img: import.meta.env.SSR ? './assets/stock-peugeot-3008.jpg' : 'https://images.unsplash.com/photo-1625231338742-36b5a86c1c97?w=800&h=450&fit=crop&auto=format',
    model: '3008 1.5 BlueHDi',
    price: '21.500',
    year: '2020',
    km: '72.800 km',
    fuel: 'Diesel',
    color: 'Nero',
  },
]

export default function Stock() {
  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Usato</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Auto usate</h1>
        </div>
      </div>

      {FILLED ? (
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CARS.map((car) => (
              <article
                key={car.model}
                className="bg-surface border border-border flex flex-col group"
              >
                {/* Photo 16:9 */}
                <div className="relative overflow-hidden aspect-video bg-border">
                  <img
                    src={car.img}
                    alt={import.meta.env.SSR && car.img.endsWith('stock-peugeot-3008.jpg') ? 'Peugeot 3008 II BlueHDi — immagine illustrativa del modello' : `${car.model} — ${car.color}, ${car.year}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {/* Plate blur — bottom-left strip where plates appear */}
                  <div
                    className="absolute bottom-0 left-0 h-8 w-28 backdrop-blur-md"
                    aria-hidden
                  />
                </div>

                {/* Card body */}
                <div className="flex flex-col flex-1 p-5 gap-3">

                  {/* Model */}
                  <h2 className="font-display text-lg text-ink font-bold leading-snug">
                    {car.model}
                  </h2>

                  {/* Price */}
                  <p className="font-display text-3xl text-accent-ink font-bold leading-none">
                    € {car.price}
                  </p>

                  {/* Spec row */}
                  <dl className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                    <div className="flex items-center gap-1">
                      <dt className="sr-only">Anno</dt>
                      <dd>{car.year}</dd>
                    </div>
                    <span className="text-border select-none">·</span>
                    <div className="flex items-center gap-1">
                      <dt className="sr-only">Chilometri</dt>
                      <dd>{car.km}</dd>
                    </div>
                    <span className="text-border select-none">·</span>
                    <div className="flex items-center gap-1">
                      <dt className="sr-only">Alimentazione</dt>
                      <dd>{car.fuel}</dd>
                    </div>
                    <span className="text-border select-none">·</span>
                    <div className="flex items-center gap-1">
                      <dt className="sr-only">Colore</dt>
                      <dd>{car.color}</dd>
                    </div>
                  </dl>

                  {/* Location */}
                  <p className="text-sm text-muted">Milano — AutoRepair</p>

                  {/* CTA */}
                  <div className="mt-auto pt-3 border-t border-border">
                    {import.meta.env.SSR ? <a className="text-xs font-medium tracking-widest uppercase text-accent-ink hover:underline" href="./contact.html">Chiedi informazioni <ButtonIcon fallback="arrow_forward"/></a> : <span className="text-xs font-medium tracking-widest uppercase text-accent-ink group-hover:underline cursor-pointer">
                      Vedi scheda <ButtonIcon fallback="arrow_forward"/>
                    </span>}
                  </div>

                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <p className="text-muted">Nessuna auto in vendita in questo momento.</p>
        </div>
      )}

    </>
  )
}
