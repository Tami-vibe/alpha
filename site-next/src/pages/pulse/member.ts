import { formatChange, formatFinancialValue } from './financial-model';
import { vehicleLabel, vehicleCoverage, vehicleRate } from './public-series';
import './member.css';

type Preferences = Record<'locations'|'industries'|'interests'|'objectives'|'indicators', string[]>;
interface User {email: string; preferences: Preferences; saved: string[]}
interface Session {user: User | null}
interface Metric {
  id: string; location: string; industry: string; indicator: string; period: string;
  value: number; unit: string; source: string; sourceKey: string; status: string;
  licenseId: string; licenseUrl: string;
  metricId: string; geographyId: string; comparisonEligible: boolean;
}

// Keep the public entry independent of the data-bearing legacy dashboard.
const escape = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const normalize = (s: string) => s.trim().toLowerCase();
const unique = (items: string[]) => Array.from(new Set(items));
const options = (items: string[]) => unique(items).sort().map(s => `<option value="${escape(s)}">${escape(s)}</option>`).join('');
const isVehicleSeries = (row:Metric) => row.metricId==='BEA:MVSALES:LIGHT_SAAR';
const indicatorLabel = (row:Metric) => isVehicleSeries(row) ? vehicleLabel : row.indicator;
const searchable = (row:Metric) => normalize([row.industry,row.indicator,isVehicleSeries(row) ? vehicleLabel+' SUVs pickups vans' : '',row.period].join(' '));
function attribution(row: Metric) {
  // Retain publisher credit. Only link to readable license pages, never data files.
  const license = escape(row.licenseId);
  const terms = /^https:\/\/[^?#]+(?:\/|\.html?)$/i.test(row.licenseUrl)
    ? `<a href="${escape(row.licenseUrl)}" target="_blank" rel="noopener noreferrer">${license} ↗</a>` : license;
  return `<small class="pmember-source">${escape(row.source)} · ${terms}</small>`;
}
const button = (label: string) => `<button type="submit" class="alpha-action">${label}</button>`;
const fields: [keyof Preferences, string, string][] = [
  ['locations','Countries, regions or cities','Italy, Liguria, Genova'],
  ['industries','Industries and niche markets','Automotive, tire dealers'],
  ['interests','Business interests','Household spending, employment'],
  ['objectives','Research objectives','Compare markets, track demand'],
  ['indicators','Preferred indicators','GDP, new car registrations']
];

function auth(register: boolean) {
  // A decorative ribbon echoing the public chart, separate from observations.
  const waves=Array.from({length:38},(_,i)=>{
    const n=i/37;
    return `<path opacity="${.4+n*.6}" d="M0 140 C140 ${145-n*105} 170 ${-110+n*420} 290 138 S445 ${275-n*330} 600 110"/>`;
  }).join('');
  return `<div class="pulse-auth">
    <aside>
      <p class="alpha-label">Free market intelligence</p>
      <p class="pulse-auth-brand">Pulse<span>.</span></p>
      <svg viewBox="0 0 600 280" aria-hidden="true">${waves}</svg>
      <a href="#indicators">Explore public indicators ↗</a>
    </aside>
    <div class="pmember-form">
    <h1>${register ? 'Create your account' : 'Log in to Pulse'}</h1>
    <p>${register ? 'Follow your markets and save research with a free account.' : 'Welcome back. Continue with your markets and saved research.'}</p>
    <form data-action="${register ? 'register' : 'login'}">
      <label>Email<input type="email" name="email" autocomplete="username" required maxlength="254"></label>
      <label>Password<input type="password" name="password" autocomplete="${register ? 'new' : 'current'}-password" required minlength="12" maxlength="128">
      ${register ? '<small>Use at least 12 characters.</small>' : ''}</label>
      ${register ? '<small>See <a href="/data-security/">what Pulse saves</a> and check the <a href="/privacy/">privacy policy</a>.</small>' :
        '<small>Need help signing in? <a href="/contact/?topic=support">Contact support</a>. Never email your password.</small>'}
      ${button(register ? 'Create free account' : 'Log in')}
    </form>
    <p>${register ? 'Already registered? <a href="#login">Log in</a>' : 'New to Pulse? <a href="#register">Create a free account</a>'}</p>
    </div>
  </div>`;
}

function preferences(user: User) {
  return `<h1>Your markets</h1>
    <p>All fields are optional. Start with one market or <a href="#dashboard">skip to your dashboard</a>. You can update these choices later.</p>
    <p>Separate choices with commas. Include a country when adding a city. Coverage varies by place and sector.</p>
    <form data-action="preferences">
    ${fields.map(([key,label,hint])=>`<label>${label}<input name="${key}" placeholder="${hint}" maxlength="1000" value="${escape(user.preferences[key].join(', '))}"></label>
      ${key==='locations'?'<small role="status" data-coverage></small>':''}`).join('')}
    ${button('Save preferences')}</form>`;
}

function account(user: User) {
  const personal = [
    user.email,
    ...fields.map(([key,label])=>label+' — '+(user.preferences[key].join(', ') || 'None selected')),
    'Saved research IDs — '+(user.saved.join('\n') || 'None saved')
  ].join('\n');
  return `<h1>Account</h1><p>${escape(user.email)}</p>
    <button type="button" data-show-record aria-expanded="false" aria-controls="account-record">View my data</button>
    <div id="account-record" hidden>
      <label>Your email, preferences and saved research IDs
        <textarea readonly rows="8" spellcheck="false">${escape(personal)}</textarea>
      </label>
      <button type="button" data-copy-account>Copy my data</button>
      <span role="status"></span>
    </div>
    <form data-action="logout">${button('Log out')}</form>
    <details class="pmember-delete"><summary>Delete account</summary>
      <p>This permanently deletes your account, preferences and saved research.</p>
      <form data-action="delete">
        <label>Confirm password<input type="password" name="password" autocomplete="current-password" required></label>
        ${button('Permanently delete account')}
      </form>
    </details>`;
}

// Score relevance only. A keyword match never implies growth or market potential.
function rank(rows: Metric[], prefs: Preferences) {
  const places = prefs.locations.map(normalize);
  const terms = unique([...prefs.industries,...prefs.indicators,...prefs.objectives,...prefs.interests]
    .flatMap(item=>normalize(item).split(/\s+/)).filter(word=>word.length>2 && !['and','the','for','with'].includes(word)));
  return rows.map(row=>{
    const place = normalize(row.location).split(', ');
    const area = places.some(p=>place.includes(p));
    const description = searchable(row);
    const matches = terms.filter(t=>description.includes(t));
    return {row, score: (area ? 5 : 0)+matches.length, area, matches};
  }).sort((a,b)=>b.score-a.score || b.row.period.localeCompare(a.row.period));
}

// Only compare the most recent adjacent observations of one eligible series.
function marketWatch(ranked: ReturnType<typeof rank>, prefs: Preferences) {
  const latest = new Map<string,Metric>();
  for (const {row,area,matches} of ranked) {
    if (!matches.length || (prefs.locations.length && !area) || !row.metricId || !row.geographyId) continue;
    const series = JSON.stringify([row.metricId,row.geographyId,row.location,row.industry,row.indicator]);
    const current = latest.get(series);
    if (!current) {latest.set(series,row);continue}
    if (!current.comparisonEligible || !row.comparisonEligible || current.source!==row.source ||
        !current.sourceKey || current.sourceKey!==row.sourceKey || current.unit!==row.unit || current.status!==row.status ||
        /%|percent|ratio/i.test(row.unit) || row.value<=0 || current.value<0) continue;
    const date = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(current.period);
    if (!date) continue;
    const [,year,month] = date;
    const prior = !month ? String(+year-1) : month==='01' ? `${+year-1}-12` : `${year}-${String(+month-1).padStart(2,'0')}`;
    if (row.period!==prior) continue;
    const change = (current.value-row.value)/row.value*100;
    if (!Number.isFinite(change) || Math.abs(change)<.005) continue;
    const value = (n: number) => n.toLocaleString('en-US',{maximumFractionDigits:6});
    return `<section class="pmember-watch" aria-label="Market watch">
      <div><span class="alpha-label">Market watch · ${escape(current.industry)}</span>
        <h2>${escape(indicatorLabel(current))} · ${escape(current.location)}</h2>
        ${attribution(current)}
      </div>
      <div><strong>${formatChange(change)}</strong>
        <small>${row.period} · ${value(row.value)} → ${current.period} · ${value(current.value)}</small>
        <small>${escape(current.unit)} · ${escape(current.status)}</small>
      </div>
    </section>`;
  }
  return '';
}

function workspace(body: HTMLElement, user: User, rows: Metric[], savedOnly: boolean, signal: AbortSignal) {
  const ranked = rank(rows,user.preferences);
  const places = rows.map(row=>row.location);
  const missing = user.preferences.locations.filter(name=>!places.some(place=>normalize(place).split(', ').includes(normalize(name))));
  const hasPrefs = Object.values(user.preferences).some(values=>values.length);
  body.innerHTML = `<h1>${savedOnly?'Saved research':'My Pulse'}</h1>
    ${savedOnly?'<p><a href="#dashboard">Browse figures to save</a></p>':`<p>${hasPrefs ? 'Matches reflect your chosen places and topics. Growth is shown separately when periods are comparable.' : 'Choose your markets to bring relevant observations to the top.'} <a href="#preferences">Edit preferences</a></p>
    ${missing.length ? `<p>No direct coverage for ${escape(missing.join(', '))}. Other places are shown separately.</p>` : ''}`}
    ${savedOnly ? '' : marketWatch(ranked,user.preferences)}
    <div class="pmember-filters">
      <label>Location<select name="location"><option value="">All locations</option>${options(places)}</select></label>
      <label>Industry<select name="industry"><option value="">All industries</option>${options(rows.map(row=>row.industry))}</select></label>
      <label>Find an indicator<input type="search" name="query" placeholder="Search by topic or period"></label>
    </div>
    <p data-count aria-live="polite"></p>
    <p data-vehicle-note hidden>${vehicleLabel}. ${vehicleCoverage} ${vehicleRate}</p>
    <div data-rows></div>
    <button type="button" data-more>Show more</button>`;
  const list = body.querySelector<HTMLElement>('[data-rows]')!;
  const more = body.querySelector<HTMLButtonElement>('[data-more]')!;
  const filter = (key: string) => body.querySelector<HTMLInputElement|HTMLSelectElement>(`[name="${key}"]`)!.value;
  let limit = 12;
  function display() {
    const query = normalize(filter('query')), location=filter('location'), industry=filter('industry');
    const saved = new Set(user.saved);
    const results = ranked.filter(({row})=>(!savedOnly || saved.has(row.id)) &&
      (!location || location===row.location) && (!industry || industry===row.industry) &&
      searchable(row).includes(query));
    body.querySelector('[data-count]')!.textContent = results.length ?
      `${Math.min(limit,results.length)} of ${results.length.toLocaleString()} observations` :
      savedOnly && !saved.size ? 'No saved research yet. Save a figure from My Pulse.' : 'No observations match these filters.';
    const visible=results.slice(0,limit);
    body.querySelector<HTMLElement>('[data-vehicle-note]')!.hidden=!visible.some(({row})=>isVehicleSeries(row));
    more.hidden=limit>=results.length;
    list.innerHTML=visible.map(({row,score,area,matches})=>{
      const reason = [...(area?['Your location']:[]), ...matches.slice(0,2)].join(' · ');
      return `<article>
        <div><small>${escape(row.industry)} · ${escape(row.location)}</small>
          <h2>${escape(indicatorLabel(row))}</h2>
          ${attribution(row)}
        </div>
        <div><strong>${escape(formatFinancialValue(row))}</strong>
          <small>${escape(row.period)} · ${escape(row.status)}</small>
          ${score && !savedOnly ? `<small class="pmember-match">Matched · ${escape(reason)}</small>` : ''}
        </div>
        <button type="button" data-save="${escape(row.id)}" aria-pressed="${saved.has(row.id)}">${saved.has(row.id)?'Saved':'Save'}</button>
      </article>`;
    }).join('');
  }
  body.querySelector('.pmember-filters')!.addEventListener('input',()=>{limit=12;display()},{signal});
  more.onclick=()=>{limit+=12;display()};
  display();
  return display;
}

export function mountMember(root: HTMLElement, showIndicators: () => void): void {
  root.classList.add('pmember');
  const lifetime = new AbortController();
  const options = {signal:lifetime.signal};
  let active: AbortController;
  let owner: string | undefined;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('pulse-session') : null;
  function clear() {
    active?.abort();
    owner=undefined;
    root.replaceChildren();
  }
  async function route() {
    clear();
    const path=location.hash.slice(1);
    const pages = {dashboard:'My Pulse',saved:'Saved research',preferences:'Preferences',account:'Account'};
    const publicForm=path==='register'||path==='login';
    if (path==='indicators') {
      lifetime.abort();
      channel?.close();
      showIndicators();
      return;
    }
    if (!publicForm && !Object.hasOwn(pages,path)) {location.replace('/pulse/');return}
    active=new AbortController();
    const {signal}=active;
    window.scrollTo(0,0);
    root.innerHTML='<div class="pmember-nav"></div><p role="alert"></p><div class="pmember-body">Loading Pulse…</div>';
    const body=root.querySelector<HTMLElement>('.pmember-body')!;
    const alert=root.querySelector<HTMLElement>('[role=alert]')!;
    const nav=root.querySelector<HTMLElement>('.pmember-nav')!;
    const failure = (error: unknown) => {
      if (signal.aborted) return;
      alert.textContent=error instanceof TypeError ? 'Pulse could not connect. Check your connection and try again.' :
        error instanceof Error ? error.message : 'Please try again.';
      alert.scrollIntoView({block:'nearest'});
    };
    async function request<T>(action:string,method='GET',data?:unknown): Promise<T> {
      const response=await fetch('/api/'+action,{method,signal,cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if (response.status===401 && !publicForm && action!=='account') {
        clear();
        location.hash='login';
        throw new Error('Session expired');
      }
      if (!response.headers.get('Content-Type')?.includes('application/json')) throw Error('Pulse accounts are currently unavailable.');
      const result=await response.json();
      signal.throwIfAborted();
      if (!response.ok) throw Error(result.error || 'Please try again.');
      return result;
    }
    try {
      const {user}=await request<Session>('session');
      if (!user && !publicForm) {location.hash='login';return}
      if (user && publicForm) {location.hash='dashboard';return}
      owner=user?.email;
      if (user) nav.innerHTML=`<nav aria-label="My Pulse">${Object.entries(pages).map(([name,label])=>
        `<a href="#${name}" ${path===name?'aria-current="page"':''}>${label}</a>`).join('')}<a href="#indicators">Public indicators</a></nav>`;
      if (user && (path==='dashboard'||path==='saved')) {
        const rows=await request<Metric[]>('market');
        const update=workspace(body,user,rows,path==='saved',signal);
        body.addEventListener('click',async event=>{
          const save=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-save]');
          if (!save) return;
          const id=save.dataset.save!;
          alert.textContent='';
          save.disabled=true;
          try {
            const result=await request<Session>('saved','PUT',{id,saved:!user.saved.includes(id)});
            user.saved=result.user!.saved;
            update();
            const next=Array.from(body.querySelectorAll<HTMLButtonElement>('[data-save]'));
            (next.find(el=>el.dataset.save===id) ?? next[0] ?? body.querySelector('input'))?.focus({preventScroll:true});
          } catch (error) {save.disabled=false;failure(error)}
        },{signal});
      } else {
        body.innerHTML=user ? (path==='preferences'?preferences(user):account(user)) : auth(path==='register');
        if (user && path==='preferences') {
          const input = body.querySelector<HTMLInputElement>('[name="locations"]')!;
          const hint = body.querySelector<HTMLElement>('[data-coverage]')!;
          // Load the private catalog only on demand, once per visit to Preferences.
          input.addEventListener('focus', async () => {
            hint.textContent='Checking available places…';
            try {
              const rows = await request<Metric[]>('market');
              const places = new Set(rows.flatMap(r=>normalize(r.location).split(', ')));
              const describe = () => {
                const query = unique(input.value.split(',').map(s=>s.trim()).filter(Boolean));
                const missing = query.filter(place=>!places.has(normalize(place)));
                hint.textContent = !query.length ? 'Enter a place to check current coverage.' :
                  missing.length ? 'No direct match for '+missing.join(', ')+'. You can still save your choices.' :
                  'These places appear in the current catalog. Available indicators vary by place.';
              };
              input.addEventListener('input', describe, {signal});
              describe();
            } catch { if (!signal.aborted) hint.textContent='Coverage is unavailable. You can still save your choices.'; }
          }, {signal, once:true});
        }
      }
      if(path==='account') {
        const record=body.querySelector<HTMLElement>('#account-record')!;
        const toggle=body.querySelector<HTMLButtonElement>('[data-show-record]')!;
        toggle.onclick=()=>{
          record.hidden=!record.hidden;
          toggle.setAttribute('aria-expanded',String(!record.hidden));
          toggle.textContent=record.hidden?'View my data':'Hide my data';
        };
        record.querySelector('button')!.onclick=async()=>{
          const data=record.querySelector('textarea')!;
          const status=record.querySelector('[role=status]')!;
          try {
            await navigator.clipboard.writeText(data.value);
            status.textContent='Copied.';
          } catch {
            data.focus();
            data.select();
            status.textContent='Your data is selected. Use the Copy command on your device.';
          }
        };
      }
      const title=body.querySelector('h1')!;
      title.tabIndex=-1;
      title.focus({preventScroll:true});
      document.title=title.textContent+' · Alpha Digital';
      body.addEventListener('submit',async event=>{
        event.preventDefault();
        const form=event.target as HTMLFormElement;
        const action=form.dataset.action!;
        const submit=form.querySelector('button')!;
        if (submit.disabled) return;
        alert.textContent='';
        submit.disabled=true;
        const values=new FormData(form);
        try {
          if (action==='preferences') {
            const prefs=Object.fromEntries(fields.map(([key])=>[key,unique(String(values.get(key)).split(',').map(s=>s.trim()).filter(Boolean))]));
            await request('preferences','PUT',prefs);
            location.hash='dashboard';
          } else {
            const result=await request<Session>(action==='delete'?'account':action,action==='delete'?'DELETE':'POST',Object.fromEntries(values));
            clear();
            window.dispatchEvent(new CustomEvent('alpha-session',{detail:result}));
            channel?.postMessage('changed');
            if (!result.user) location.replace('/pulse/');
            else location.hash=action==='register'?'preferences':'dashboard';
          }
        } catch(error) {submit.disabled=false;failure(error)}
      },{signal});
    } catch(error) {
      if (!signal.aborted) {
        body.innerHTML='<a href="#indicators">Return to public indicators</a>';
        failure(error);
      }
    }
  }
  // Remove member data before page snapshots and revalidate when returning to a tab.
  window.addEventListener('pagehide',clear,options);
  window.addEventListener('pageshow',event=>{if(event.persisted) void route()},options);
  window.addEventListener('hashchange',route,options);
  channel?.addEventListener('message',route);
  document.addEventListener('visibilitychange',async ()=>{
    if (document.hidden || !owner) return;
    const previous=owner;
    try {
      const session=await fetch('/api/session',{cache:'no-store',signal:active.signal});
      const {user}: Session=await session.json();
      if (owner===previous && user?.email!==owner) void route();
    } catch {if (owner===previous) void route()}
  },options);
  void route();
}
