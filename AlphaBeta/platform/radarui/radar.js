const search = document.querySelector('#search')
if (search && navigator.geolocation) {
  const button = document.querySelector('#gps')
  const status = document.querySelector('#geo-status')
  button.hidden = false
  button.addEventListener('click', () => {
    button.disabled = true
    status.hidden = false
    status.textContent = 'Finding your location…'
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const query = new URLSearchParams(new FormData(search))
      query.delete('place')
      query.set('view','map')
      query.set('lat', coords.latitude.toFixed(4))
      query.set('lon', coords.longitude.toFixed(4))
      location.assign('/?' + query)
    }, () => {
      status.textContent = 'Location unavailable. Enter a Milan postcode or search from Milan centre.'
      button.disabled = false
      document.querySelector('#place').focus()
    }, {timeout: 8000, maximumAge: 60000})
  })
}
search?.querySelector('#place')?.addEventListener('input', () => {
  for (const field of search.querySelectorAll('[name=lat],[name=lon]')) field.remove()
})
async function openRadar(el) {
  const status=document.querySelector('#map-status')
  try {
    const css=document.createElement('link')
    css.rel='stylesheet'
    css.href='/assets/leaflet.css'
    const styled=new Promise((ok,fail)=>{css.onload=ok;css.onerror=fail})
    document.head.append(css)
    const json=async path=>{const response=await fetch(path);if(!response.ok)throw Error();return response.json()}
    const [module,,boundary,data]=await Promise.all([
      import('/assets/location.js'),import('/assets/leaflet.js'),json('/assets/milano.geojson'),json(el.dataset.points),styled
    ])
    el.dataset.lat=data.centre[0]
    el.dataset.lng=data.centre[1]
    el.dataset.zoom='11'
    module.mountLocation(window.L,el,'',boundary,data.points)
    status.textContent=data.points.length+' nearby providers. Select a pin to open its listing.'
  } catch {
    status.textContent='The map could not load. Nearby listings are available below.'
  }
}
const mapElement=document.querySelector('#map')
if(mapElement)openRadar(mapElement)
