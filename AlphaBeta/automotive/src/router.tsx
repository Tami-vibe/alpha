import { createContext, useContext, type ReactNode } from 'react'
import {pageHref} from './lib/document'

export type Page =
  | 'home'
  | 'services'
  | 'service-detail'
  | 'estimate'
  | 'insurance'
  | 'gallery'
  | 'about'
  | 'reviews'
  | 'faq'
  | 'area'
  | 'comune-detail'
  | 'contact'
  | 'legal'
  | 'stock'
  | 'sitemap'
  | '404'

export type NavParams = Record<string, string>
export type NavigateFn = (page: Page, params?: NavParams) => void

export interface RouterState {
  page: Page
  params: NavParams
  navigate: NavigateFn
}

export const RouterContext = createContext<RouterState>({
  page: 'home',
  params: {},
  navigate: () => {},
})

export const useRouter = () => useContext(RouterContext)

// Keep download links usable as normal anchors and use the active router in the canvas.
export function PageLink({page,topic,children}:{page:Page;topic?:string;children:ReactNode}){
  const {navigate}=useRouter()
  return <a href={pageHref(page)+(topic?'#'+topic:'')} onClick={event=>{
    if(event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
      event.preventDefault()
      navigate(page,topic?{topic}:{})
    }
  }}>{children}</a>
}
