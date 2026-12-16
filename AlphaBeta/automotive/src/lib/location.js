// Pulse's offline Leaflet / Natural Earth atlas, scoped to a single owner-supplied location.
export function mountLocation(L,el,atlasURL,pulseData,nearby=[]){
  const {lat,lng,zoom,radius,provider}=el.dataset
  const point=[Number(lat),Number(lng)]
  if(!lat||!lng||!point.every(Number.isFinite)||Math.abs(point[0])>85||Math.abs(point[1])>180)return
  const pulse=provider==='pulse'
  const map=L.map(el,{center:point,zoom:Number(zoom)||6,zoomSnap:pulse?.25:1,minZoom:pulse?7:2,maxZoom:pulse?15:18,zoomControl:!pulse,preferCanvas:nearby.length>100,scrollWheelZoom:false})
  if(pulse){
    L.control.zoom({position:'topright'}).addTo(map)

  }
  let fitTowns,previousWidth
  let active=true
  map.attributionControl.setPrefix('')
  const notice=document.createElement('div')
  notice.className='ab-map-status';notice.role='status';notice.hidden=true;el.append(notice)
  let timer
  function show(message){notice.textContent=message;notice.hidden=!message}
  function outline(){
    el.dataset.layer='regional'
    map.attributionControl.addAttribution('Natural Earth')
    fetch(atlasURL).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
      if(active)L.geoJSON(data,{interactive:false,style:{weight:1,color:'#798c87',fillColor:'#dde7de',fillOpacity:1}}).addTo(map).bringToBack()
    }).catch(()=>{if(active)show('Mappa non disponibile. Usa il link alle indicazioni stradali.')})
  }
  if(pulse){
    const towns=new Set(JSON.parse(el.dataset.towns||'[]'))
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map)
    map.attributionControl.addAttribution('Pulse · <a href="https://www.istat.it/it/archivio/222527" target="_blank" rel="noopener">ISTAT 2026</a>')
    const draw=data=>{
      if(!active)return
      const shapes=L.geoJSON(data,{style:feature=>({weight:1,color:'#a4b9ac',fillColor:towns.has(feature.properties.NAME)?'#f5f3e7':'#e0eadb',fillOpacity:.38}),
        onEachFeature:(feature,layer)=>{
          const label=document.createElement('span');label.textContent=feature.properties.NAME
          layer.bindTooltip(label,{permanent:towns.has(label.textContent),direction:'center',className:'ws-town-label'})
        }}).addTo(map).bringToBack()
      const bounds=L.latLngBounds([point])
      for(const shop of nearby)bounds.extend([shop.lat,shop.lon])
      for(const layer of shapes.getLayers())if(towns.has(layer.feature.properties.NAME))bounds.extend(layer.getCenter())
      fitTowns=()=>{
        const card=el.parentElement.querySelector('.ws-contact-card')
        const offset=card&&getComputedStyle(el).position==='absolute'?card.offsetLeft+card.offsetWidth:0
        map.fitBounds(bounds,{paddingTopLeft:[offset+52,50],paddingBottomRight:[62,48],maxZoom:13,animate:false})
      }
      map.setMaxBounds(shapes.getBounds().extend(bounds).pad(.3));fitTowns();el.dataset.layer='pulse'
    }
    if(pulseData)draw(pulseData)
    else fetch(new URL(el.dataset.boundary.split('/').pop(),new URL(atlasURL,document.baseURI))).then(r=>{
      if(!r.ok)throw Error();return r.json()
    }).then(draw).catch(()=>{if(active)show('Cartografia non disponibile. Usa le indicazioni stradali.')})
  }else if(provider==='osm'||provider==='original'){
    el.dataset.layer='loading';show('Caricamento della mappa stradale…')
    const tiles=L.tileLayer(provider==='original'?'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png':'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'origin',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'})
    function fallback(){
      if(!active||el.dataset.layer!=='loading')return
      clearTimeout(timer);tiles.remove();map.setView(point,6);outline()
      show('Strade non disponibili. Vista regionale della posizione indicata.')
    }
    tiles.on('tileload',()=>{clearTimeout(timer);el.dataset.layer='streets';show('')})
    // Leaflet still reads the map after firing load. Remove the layer after that callback returns.
    tiles.on('load',()=>{if(el.dataset.layer==='loading')queueMicrotask(fallback)})
    timer=setTimeout(fallback,10000);tiles.addTo(map)
  }else outline()
  if(Number(radius)>0)L.circle(point,{radius:Number(radius)*1000,color:'#246b53',weight:2}).addTo(map)
  if(nearby.length){
    if(el.dataset.points)L.circleMarker(point,{radius:6,color:'#fff',weight:2,fillColor:'#1958a8',fillOpacity:1}).addTo(map).bindTooltip('Search centre')
    for(const shop of nearby){
      const label=document.createElement('span');label.textContent=shop.name
      const link=document.createElement('a');link.textContent=shop.name;link.href=shop.href
      L.circleMarker([shop.lat,shop.lon],{radius:8,color:'#fff',weight:2,fillColor:'#166549',fillOpacity:1})
        .addTo(map).bindTooltip(label).bindPopup(link)
    }
  }else if(provider==='original'||pulse){
    const pin=document.createElement('span'),car=document.createElement('img')
    pin.className='ar-map-pin-head';pin.style.cssText='display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--ab-accent-700);border:2.5px solid white;box-shadow:0 2px 8px #0004'
    car.src=el.dataset.pinIcon;car.width=20;car.height=20;car.alt='';pin.append(car)
    const tail=document.createElement('span');tail.style.cssText='display:block;width:0;margin:auto;border-left:7px solid transparent;border-right:7px solid transparent;border-top:13px solid var(--ab-accent-700)'
    const wrap=document.createElement('span');wrap.append(pin,tail)
    const name=document.createElement('strong');name.textContent=el.dataset.label
    const popup=document.createElement('span');popup.append(name,document.createElement('br'),el.dataset.address||'')
    L.marker(point,{icon:L.divIcon({className:'ab-location-pin',html:wrap,iconSize:[40,52],iconAnchor:[20,52]}),alt:'Sede'}).addTo(map).bindPopup(popup,{closeButton:false,className:'ar-popup'})
  }else{
    const marker=L.marker(point,{icon:L.divIcon({className:'ab-location-pin',html:'<span style="display:block;width:19px;height:19px;border:3px solid white;border-radius:50%;background:var(--ab-accent-700);box-shadow:0 0 0 2px var(--ab-accent-700)"></span>',iconSize:[19,19]}),title:'Sede',alt:'Sede'}).addTo(map)
    const label=document.createElement('span')
    label.textContent=el.dataset.label||'Sede'
    marker.bindTooltip(label,{permanent:true,direction:'right',offset:[8,0]})
  }
  const badge=el.closest('.ws-contact')?.querySelector('[data-open-status]')
  let clock
  if(badge){
    const schedule=JSON.parse(badge.dataset.openStatus),days=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica']
    const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Rome',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    const update=()=>{
      const t=Object.fromEntries(fmt.formatToParts(new Date()).map(p=>[p.type,p.value]))
      const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(t.weekday),time=t.hour+':'+t.minute
      const open=schedule.some(row=>{
        const [first,last=first]=row.day.split(/\s*[-–]\s*/)
        return !row.closed && days.indexOf(first)>=0 && day>=days.indexOf(first) && day<=days.indexOf(last) && time>=row.open && time<row.close
      })
      badge.dataset.open=String(open);badge.textContent=open?'Aperto ora':'Chiuso ora';badge.hidden=false
    }
    update();clock=setInterval(update,60000)
  }
  const observer=new ResizeObserver(()=>{map.invalidateSize();if(fitTowns&&previousWidth!==el.clientWidth)fitTowns();previousWidth=el.clientWidth});observer.observe(el)
  return ()=>{active=false;clearTimeout(timer);clearInterval(clock);notice.remove();observer.disconnect();map.remove()}
}
