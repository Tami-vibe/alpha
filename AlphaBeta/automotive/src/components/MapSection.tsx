import SectionEyebrow from './SectionEyebrow'
import { useEffect, useRef } from 'react'
import { NavigationArrow, MapPin, Phone, Clock, AppleLogo } from '@phosphor-icons/react'
import { COMUNI, SHOP, openDot } from '../data/shop'
import {mountLocation} from '../lib/location.js'
import atlasURL from '../lib/atlas-countries.json?url'
import {hours, type Section} from '../lib/document'

let leafletPromise: Promise<typeof import('leaflet')> | null = null
const loadLeaflet = () => leafletPromise ??= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([m]) => m)

// CartoDB Positron — pale land, white roads, grey labels, light-teal water. No API key required.
const TILE_URL = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'

// Pin HTML: brand accent circle + Phosphor Car duotone icon + CSS triangle tail
const carIconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="white" viewBox="0 0 256 256"><path d="M184,176h40v24a8,8,0,0,1-8,8H192a8,8,0,0,1-8-8ZM32,200a8,8,0,0,0,8,8H64a8,8,0,0,0,8-8V176H32ZM194.11,44.75A8,8,0,0,0,186.8,40H69.2a8,8,0,0,0-7.31,4.75L32,112H224Z" opacity="0.2"></path><path d="M240,104H229.2L201.42,41.5A16,16,0,0,0,186.8,32H69.2a16,16,0,0,0-14.62,9.5L26.8,104H16a8,8,0,0,0,0,16h8v80a16,16,0,0,0,16,16H64a16,16,0,0,0,16-16V184h96v16a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16V120h8a8,8,0,0,0,0-16ZM69.2,48H186.8l24.89,56H44.31ZM64,200H40V184H64Zm128,0V184h24v16Zm24-32H40V120H216ZM56,144a8,8,0,0,1,8-8H80a8,8,0,0,1,0,16H64A8,8,0,0,1,56,144Zm112,0a8,8,0,0,1,8-8h16a8,8,0,0,1,0,16H176A8,8,0,0,1,168,144Z"></path></svg>'
const PIN_HTML = `
  <div style="display:flex;flex-direction:column;align-items:center;width:40px;height:52px">
    <div class="ar-map-pin-head" style="
      width:40px;height:40px;border-radius:50%;
      background:var(--ab-accent-700,#2F59ED);
      border:2.5px solid white;
      box-shadow:0 2px 8px rgba(0,0,0,0.24);
      display:flex;align-items:center;justify-content:center;
    ">${carIconSvg}</div>
    <div class="ar-map-pin-tail" style="
      width:0;height:0;margin-top:-1px;
      border-left:7px solid transparent;
      border-right:7px solid transparent;
      border-top:13px solid var(--ab-accent-700,#2F59ED);
    "></div>
  </div>
`

export default function MapSection() {
  const {lat, lng, name, address, city} = SHOP
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<import('leaflet').Map | null>(null)

  useEffect(() => {
    const el = mapEl.current
    if (!el || !Number.isFinite(lat) || !Number.isFinite(lng)) return
    let cancelled = false
    loadLeaflet().then(L => {
      if (cancelled) return
      // Guard against React Strict Mode double-fire leaving a stale _leaflet_id
      if ((el as HTMLElement & { _leaflet_id?: number })._leaflet_id) return

      const map = L.map(el, {
        center: [lat, lng],
        zoom: 16,
        zoomControl: true,
        scrollWheelZoom: false,
        attributionControl: false,
      })

      L.tileLayer(TILE_URL, { maxZoom: 19, subdomains: 'abcd' }).addTo(map)

      L.control.attribution({ position: 'bottomleft', prefix: false })
        .addAttribution(ATTRIBUTION)
        .addTo(map)

      const icon = L.divIcon({
        html: PIN_HTML,
        className: '',
        iconSize: [40, 52],
        iconAnchor: [20, 52],
        popupAnchor: [0, -56],
      })

      const popup = document.createElement('div')
      const titleEl = document.createElement('strong')
      titleEl.style.fontFamily = 'Outfit,sans-serif'
      titleEl.style.fontSize = '13px'
      titleEl.textContent = name
      const addrEl = document.createElement('span')
      addrEl.style.fontSize = '12px'
      addrEl.style.color = '#6D7589'
      addrEl.textContent = `${address}, ${city}`
      popup.append(titleEl, document.createElement('br'), addrEl)

      L.marker([lat, lng], { icon })
        .addTo(map)
        .bindPopup(popup, { closeButton: false, className: 'ar-popup' })

      mapRef.current = map
    })

    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [lat,lng,name,address,city])

  return (
    <section aria-labelledby="map-heading" className="w-full">

      {/* Map — full width, 240px mobile / 480px desktop. isolation:isolate keeps Leaflet z-indices contained */}
      <div
        ref={mapEl} data-ab-location={import.meta.env.SSR && Number.isFinite(lat) && Number.isFinite(lng) ? '' : undefined}
        data-pin-icon={import.meta.env.SSR?'data:image/svg+xml,'+encodeURIComponent(carIconSvg):undefined} data-lat={import.meta.env.SSR?lat:undefined} data-lng={import.meta.env.SSR?lng:undefined} data-label={import.meta.env.SSR?name:undefined} data-address={import.meta.env.SSR?[address,city].filter(Boolean).join(', '):undefined} data-zoom={import.meta.env.SSR?'16':undefined} data-provider={import.meta.env.SSR?'original':undefined}
        className="w-full"
        style={{ height: 'clamp(240px, 40vw, 480px)', isolation: 'isolate' }}
        aria-label={`Mappa: ${SHOP.name}, ${SHOP.address}, ${SHOP.city}`}
        role="img"
      />

      {/* Info bar below the map */}
      <div className="bg-surface border-t border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-8 lg:py-10">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">

            {/* Address + ragione sociale */}
            <div>
              <div className="flex items-center gap-3 mb-3">
                <SectionEyebrow field="mapEyebrow" className="text-accent-ink text-xs font-medium tracking-widest uppercase">Dove trovarci</SectionEyebrow>
              </div>
              <h2 id="map-heading" className="font-display text-2xl lg:text-3xl text-ink mb-1">
                {SHOP.address}
              </h2>
              <p className="text-muted text-base">
                {SHOP.cap} {SHOP.city} ({SHOP.province}) &mdash; {SHOP.name}
              </p>
            </div>

            {/* Outbound nav buttons */}
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <a
                href={SHOP.appleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 border border-border text-ink px-6 py-3 text-xs font-medium tracking-widest uppercase hover:border-accent hover:text-accent-ink transition-colors"
              >
                <NavigationArrow size={14} weight="duotone" />
                Indicazioni Apple Maps
              </a>
              <a
                href={SHOP.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 border border-border text-ink px-6 py-3 text-xs font-medium tracking-widest uppercase hover:border-accent hover:text-accent-ink transition-colors"
              >
                <NavigationArrow size={14} weight="duotone" />
                Indicazioni Google Maps
              </a>
            </div>

          </div>
        </div>
      </div>

      {/* Popup style overrides */}
      <style>{`
        .ar-popup .leaflet-popup-content-wrapper {
          border-radius: 0;
          box-shadow: 0 2px 12px rgba(0,0,0,0.12);
          padding: 0;
        }
        .ar-popup .leaflet-popup-content {
          margin: 10px 14px;
        }
        .ar-popup .leaflet-popup-tip {
          background: #fff;
        }
        .leaflet-attribution-flag { display: none !important; }
        .leaflet-control-attribution {
          font-size: 10px;
          background: rgba(255,255,255,0.75);
          padding: 2px 6px;
        }
      `}</style>

    </section>
  )
}

export function BusinessLocation({section}:{section:Section}){
  const ref=useRef<HTMLDivElement>(null)
  const c=section.content
  useEffect(()=>{
    let cancelled=false,cleanup:(() => void)|undefined
    loadLeaflet().then(L=>{if(!cancelled&&ref.current)cleanup=mountLocation(L,ref.current,atlasURL,undefined)})
    return ()=>{cancelled=true;cleanup?.()}
  },[c.lat,c.lng,c.zoom,c.radius,c.provider])
  return <section id={section.id} className="ab-map bg-surface py-16 lg:py-24"><div className="ab-map-inner max-w-screen-xl mx-auto px-4 lg:px-8">
    <h2 className="font-display text-4xl lg:text-5xl">{c.title}</h2><p className="my-4">{[SHOP.address,SHOP.city].filter(Boolean).join(', ')}</p>
    {c.lat && c.lng ? <><div ref={ref} data-ab-location="" data-label={SHOP.city || SHOP.address || "Sede"} data-lat={c.lat} data-lng={c.lng} data-zoom={c.zoom} data-radius={c.radius} data-provider={c.provider} style={{height:'clamp(260px,38vw,420px)',background:'#dce7ed'}} aria-label="Mappa della sede"/>
    <a className="inline-block underline mt-4" href={'https://www.openstreetmap.org/directions?route=;'+c.lat+','+c.lng}>Indicazioni stradali</a></> : <p>Coordinate da confermare.</p>}
  </div></section>
}

export function PulseContact({section}:{section:Section}){
  const ref=useRef<HTMLDivElement>(null),c=section.content
  const lat=c.lat||String(SHOP.lat??''),lng=c.lng||String(SHOP.lng??'')
  const address=[SHOP.address,SHOP.city].filter(Boolean).join(', ')
  const destination=lat&&lng?lat+','+lng:address
  const schedule=hours.openingHours||(!SHOP.hours?.length?hours.sampleHours:'')
  useEffect(()=>{
    let cancelled=false,cleanup:(() => void)|undefined
    loadLeaflet().then(L=>{if(!cancelled&&ref.current)cleanup=mountLocation(L,ref.current,atlasURL,undefined)})
    return ()=>{cancelled=true;cleanup?.()}
  },[lat,lng,c.mapProvince,SHOP.name,address,schedule,SHOP.hours,COMUNI])
  return <section id={section.id} className="ws-contact" aria-labelledby={section.id+'-name'}>
    <div className="ws-contact-stage">
      <div className="ws-pulse-map" ref={ref} data-ab-location="" data-provider="pulse" data-boundary={'assets/pulse-it-'+c.mapProvince+'.json'} data-towns={JSON.stringify(COMUNI)}
        data-zoom="12" data-pin-icon={'data:image/svg+xml,'+encodeURIComponent(carIconSvg)} data-label={SHOP.name} data-address={address} data-lat={lat} data-lng={lng} aria-label={'Mappa dei comuni · '+SHOP.city}/>
      <div className="ws-contact-card">
        <SectionEyebrow className="ab-kicker" field="mapEyebrow">Dove trovarci</SectionEyebrow>
        <h2 id={section.id+'-name'}>{SHOP.name}</h2>
        {address&&<address><MapPin aria-hidden/>{address} {c.mapProvince&&'('+c.mapProvince+')'}</address>}
        {SHOP.phone&&<p><Phone aria-hidden/><a href={'tel:'+SHOP.phone}>{SHOP.phoneDisplay||SHOP.phone}</a></p>}
        <div className="ws-contact-hours"><Clock aria-hidden/>{schedule?<span>{openDot()}{schedule}</span>:<div>{SHOP.hours?.map(h=><p key={h.day}><span>{h.day}</span><b>{h.closed?'Chiuso':h.open+'–'+h.close}</b></p>)}</div>}
          {!schedule&&!!SHOP.hours?.length&&<small hidden data-open-status={JSON.stringify(SHOP.hours)} />}</div>
        {destination&&<div className="ws-directions">
          <a href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(destination)} target="_blank" rel="noopener noreferrer"><MapPin/>Google Maps</a>
          <a href={'https://maps.apple.com/?daddr='+encodeURIComponent(destination)} target="_blank" rel="noopener noreferrer"><AppleLogo/>Apple Maps</a>
        </div>}
      </div>
    </div>
    <div className="ws-contact-area"><div><SectionEyebrow className="ab-kicker" field="areaEyebrow">Area di intervento</SectionEyebrow><h3>{c.title}</h3></div>
      <ul>{COMUNI.map(name=><li key={name}>{name}</li>)}</ul></div>
  </section>
}
