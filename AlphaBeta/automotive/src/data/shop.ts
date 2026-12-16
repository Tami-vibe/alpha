import { createElement } from 'react'
import type { ServiceArtwork } from '../components/ServiceSection'
import { site, photo } from '../lib/document'
import { openStatus, textRows } from '../lib/openingHours'
export let SHOP = site.data.shop
const services = () => site.data.services.map((service): typeof service & ServiceArtwork => ({...service, img: photo(service.img)}))
export let SERVICES = services()
export let COMUNI = site.data.areas
export let FAQ_ITEMS = site.data.faq

export function refreshShop(){
  SHOP=site.data.shop;SERVICES=services();COMUNI=site.data.areas;FAQ_ITEMS=site.data.faq
}

/** Open state from the saved schedule in the shop's time zone; null when the schedule is unknown. */
export function isShopOpen(): boolean | null {
  const written = textRows((SHOP as { openingHours?: string }).openingHours)
  return openStatus(written.length ? written : SHOP.hours, new Date(), (SHOP as { timeZone?: string }).timeZone)
}

/** Blinking green (open) or red (closed) light; nothing when the schedule can't be read. */
export function openDot() {
  const open = isShopOpen()
  return open === null ? null : createElement('i', { className: 'ab-open-dot', 'data-open': String(open), role: 'img', 'aria-label': open ? 'Aperto ora' : 'Chiuso ora', title: open ? 'Aperto ora' : 'Chiuso ora' })
}

