import definitions from './semantic-definitions.json';
import { withSignalMotion, signalMotionLabel, type PixelStyle } from './signal-motion';
import originals from './archive/alpha-before-hackernoon.json';
import catalog from './official-catalog.json';
import { officialIcons, pixelIconMarkup } from './geometry';
import type { InventoryEntry } from './library';

const roles: Record<string,[string,string,string]> = {
 '52a9308921':['Menu','Opens the mobile website navigation.','Navigation & policies'],
 '300fd7c5f6':['Scroll down','Moves the visitor to the next section.','Navigation & policies'],
 '9f8fb95e37':['Software','Software engineering and custom development.','Capabilities'],
 '46cb82570e':['Applications','Digital products, tools and business applications.','Capabilities'],
 '1168ad736e':['Websites','Websites and digital experiences.','Capabilities'],
 '71b66605dd':['Engineering','The technical systems behind digital products.','Capabilities'],
 'e394746d91':['Advertising','Paid campaigns, reach and demand generation.','Capabilities'],
 'a8a5eeed14':['Cloud','Cloud services, hosting and infrastructure.','Capabilities'],
 '4465add340':['Data','Stored information and connected data systems.','Capabilities'],
 '5f742e8870':['Brand','Visual identity and the expression of the Alpha brand.','Brand & communication'],
 'dfd183e5f6':['Software & Applications','Business applications, platforms and integrations.','Capabilities'],
 '8914284b98':['Websites & Digital Experiences','Responsive websites, landing pages and web experiences.','Capabilities'],
 'e147ba1813':['Lead Generation & Advertising','Search and social campaigns that generate demand.','Capabilities'],
 'a1f9152a69':['Cloud, Data & Automation','Infrastructure, connected systems and automated workflows.','Capabilities'],
 '2d9d86186e':['Continue / Arrow right','Continues to a service, page or next step.','Navigation & policies'],
 '18ff11c8b3':['Applications / Service','Software products Alpha develops and operates.','Capabilities'],
 '374758a154':['Web platforms','Websites and digital services Alpha builds and runs.','Capabilities'],
 'fb7944d899':['Integrations','Connections between products and the systems they use.','Capabilities'],
 'ed6c5023f8':['Digital advertising','Google Ads, Meta campaigns and audience strategy.','Capabilities'],
 'ceb3c78233':['Cloud & Infrastructure','Hosting architecture, deployments and infrastructure.','Capabilities'],
 '68c3835bef':['Data & Analytics','Reporting, measurement and connected data sources.','Capabilities'],
 '507e0a5424':['Brand identity','A consistent visual identity across digital touchpoints.','Brand & communication'],
 'b4c7be0a03':['Design systems','Reusable interface foundations, components and patterns.','Brand & communication'],
 '37a86d3ebd':['Digital communication','Brand messaging and communication across digital channels.','Brand & communication'],
 '9e28faf0bd':['Interface design','The screens, controls and interactions of a product.','Brand & communication'],
 '3e31a546ff':['Company','Information about Alpha Digital Company.','Navigation & policies'],
 '0d628aa1f6':['Institutions','Services and information for institutional partners.','Navigation & policies'],
 '966a5461f1':['Data & Security','Data protection, security and trust.','Navigation & policies'],
 '79df130ce3':['Accessibility','Inclusive access to the website and its services.','Navigation & policies'],
 'd441a431b8':['Colophon','The site’s design, construction and identity notes.','Navigation & policies'],
 '6ec3fd9e0b':['Privacy Policy','How personal information is handled.','Navigation & policies'],
 '437a9a386c':['Cookie Policy','How the website uses cookies and similar technologies.','Navigation & policies'],
 'bc87ae9280':['Brand & Design / Service','Brand identity and consistency across digital touchpoints.','Brand & communication'],
 '6c596bc1fc':['External / Arrow up right','Opens a destination or points to a contact action.','Navigation & policies'],
 'e5ce42e13f':['Contact','A direct way to start a conversation with Alpha.','Brand & communication'],
 '536b1a4f69':['Investors','Investment information and investor relationships.','Navigation & policies'],
 '7d5782aa2a':['Contact us / Cinematic','The contact action in the cinematic website experiment.','Brand & communication'],
 'runtime-close':['Close menu','Dismisses the open mobile navigation.','Navigation & policies'],
 'sprite-heart':['Heart / Motion','An identity accent used in animated sprite packs.','Motion assets'],
 'sprite-arrow':['Arrow / Motion','A directional accent used in animated sprite packs.','Motion assets'],
 'sprite-star':['Star / Motion','A star accent used in animated sprite packs.','Motion assets'],
 'sprite-orbit':['Orbit / Motion','An orbital accent used in animated sprite packs.','Motion assets'],
 'sprite-cube':['Cube / Motion','A dimensional accent used in animated sprite packs.','Motion assets'],
 'sprite-bracket':['Bracket / Motion','A code accent used in animated sprite packs.','Motion assets'],
 'sprite-grid':['Grid / Motion','A modular accent used in animated sprite packs.','Motion assets'],
 'cinematic-burger':['Menu / Cinematic','The mobile menu control in the cinematic experiment.','Navigation & policies'],
 'glyph-up-right':['Arrow up right / Text','A typographic directional cue used alongside links.','Navigation & policies'],
 'glyph-down':['Arrow down / Text','A typographic cue to continue scrolling.','Navigation & policies'],
 'credits-license':['Credits & Licenses','Attribution notices and license terms for every asset used on the site.','Navigation & policies'],
};
export const comparisonGroups=['Capabilities','Brand & communication','Navigation & policies','Motion assets'];
export const comparisonEntries=(entries:InventoryEntry[])=>entries.filter(e=>e.kind==='icon'&&e.id in originals).sort((a,b)=>comparisonGroups.indexOf(roles[a.id][2])-comparisonGroups.indexOf(roles[b.id][2]));
export function role(entry:InventoryEntry){const [name,meaning,category]=roles[entry.id];return {name,meaning,category};}
export function replacement(entry:InventoryEntry,source:string,style?:PixelStyle){
 if(source==='pixel'){const current=officialIcons[entry.id];return {id:'pixel:'+current.name,name:current.name,source:'pixel',markup:pixelIconMarkup(entry.id,true,style),category:'Alpha pixel',inventoryIds:[entry.id],upstreamPath:'',sha256:''};}
 const exact=catalog.find(a=>a.source===source&&a.inventoryIds.includes(entry.id));
 const current=officialIcons[entry.id];
 return exact??catalog.find(a=>a.source===current.source&&a.name===current.name)!;
}
export function comparisonSearch(entry:InventoryEntry,source:string){const r=role(entry),asset=replacement(entry,source);return `${r.name} ${r.meaning} ${r.category} ${asset.name} ${entry.usage.map(u=>u.page+' '+u.component+' '+u.file).join(' ')}`.toLowerCase();}
function specimen(markup:string,original:boolean){
 const svg=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
 svg.setAttribute('class','icon-studio-svg');svg.setAttribute('aria-hidden','true');
 if(original){svg.removeAttribute('data-icon-family');svg.querySelectorAll('[data-pixel-accent]').forEach(n=>n.setAttribute('style','animation:none;opacity:1'));}
 return document.importNode(svg,true);
}
export function comparisonRow(entry:InventoryEntry,source:string,index:number,style?:PixelStyle):HTMLElement {
 const r=role(entry),asset=replacement(entry,source,style),current=officialIcons[entry.id];
 const row=document.createElement('article');row.className='icon-comparison icon-studio-symbol';row.dataset.iconId=entry.id;row.dataset.replacement=asset.id;
 const info=document.createElement('div');info.className='icon-comparison-info';
 const eyebrow=document.createElement('p');eyebrow.className='icon-comparison-eyebrow';eyebrow.textContent=`${String(index+1).padStart(2,'0')} / ${r.category}`;
 const title=document.createElement('h3');title.textContent=r.name;
 const meaning=document.createElement('p');meaning.className='icon-comparison-meaning';meaning.textContent=r.meaning;
 const pages=[...new Set(entry.usage.map(u=>u.page))];
 const locations=document.createElement('details');locations.className='icon-comparison-locations';
 const summary=document.createElement('summary');const firstPage=pages[0]==='home'?'Homepage':pages[0]?.replaceAll('-',' ');summary.textContent=`Website locations · ${firstPage}${pages.length>1?` + ${pages.length-1} more pages`:''}`;locations.append(summary);
 const seen=new Set<string>();for(const use of entry.usage){const key=use.route+use.component;if(seen.has(key))continue;seen.add(key);const a=document.createElement('a');a.href=use.route;const component:Record<string,string>={HEADER:'Header navigation',NAV:'Footer navigation',build:'What we build',software:'Software services',growth:'Growth services',design:'Design services'};a.textContent=`${use.page==='home'?'Homepage':use.page.replaceAll('-',' ')} / ${component[use.component]??use.component}`;const file=document.createElement('code');file.textContent=use.file;a.append(file);locations.append(a);}
 const definition=definitions.find(d=>d.id===entry.id);
 if(definition){const detail=document.createElement('p');detail.className='icon-comparison-meaning';detail.textContent='Symbol: '+definition.visualDefinition;info.append(eyebrow,title,meaning,detail,locations);}else info.append(eyebrow,title,meaning,locations);
 const pair=document.createElement('div');pair.className='icon-comparison-pair';
 const before=document.createElement('figure');before.className='icon-comparison-before';
 const beforeLabel=document.createElement('figcaption');beforeLabel.textContent='Original Alpha';
 const beforeVisual=document.createElement('div');beforeVisual.className='icon-comparison-visual';beforeVisual.append(specimen((originals as Record<string,string>)[entry.id],true));
 const beforeNote=document.createElement('small');beforeNote.textContent='Archived before HackerNoon';before.append(beforeLabel,beforeVisual,beforeNote);
 const arrow=document.createElement('span');arrow.className='icon-comparison-arrow';arrow.textContent='→';arrow.setAttribute('aria-hidden','true');
 const after=document.createElement('figure');after.className='icon-comparison-after';
 const afterLabel=document.createElement('figcaption');afterLabel.textContent='Replacement';
 const afterVisual=document.createElement('div');afterVisual.className='icon-comparison-visual icon-studio-preview';const svg=specimen(asset.source==='line'?withSignalMotion(asset.markup,asset.name,true,'line'):asset.markup,false);svg.setAttribute('data-icon-family',asset.source);afterVisual.append(svg);
 const afterName=document.createElement('small');afterName.textContent=`${asset.source==='pixel'?(asset.name.startsWith('alpha-')?'Alpha':'HackerNoon · Outline'):'Lucide'} / ${asset.name}`;after.append(afterLabel,afterVisual,afterName);
 const state=document.createElement('p');state.className='icon-comparison-state';state.textContent='Motion · '+signalMotionLabel(asset.name,asset.source);
 after.append(state);pair.append(before,arrow,after);row.append(info,pair);row.dataset.preview='ready';return row;
}
