// Run with a new Playwright page against a disposable, local Pulse database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function runPulseContract(p, base='http://127.0.0.1:8080') {
  assert.match(base, /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  const email = 'smoke-'+randomUUID()+'@example.com', password=randomUUID();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const request=p.context().request;
  const form=action=>p.locator(`form[data-action="${action}"]`);
  const submit=action=>form(action).locator('button[type="submit"]').click();
  const nav=page=>p.locator(`.pmember-nav a[href="#${page}"]`).click();
  const header=page=>p.locator(`header a[href="/pulse/#${page}"]:visible`).first();
  const rows=p.locator('[data-rows] article');
  const width=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow on '+p.url());
  const anonymous=async()=>{
    assert.equal((await request.get(base+'/api/market')).status(),401);
    assert.equal((await request.get(base+'/api/export')).status(),401);
    // Vite explicitly denies the archive. The Go site omits it entirely.
    const archive=await request.get(base+'/pulse/api/v1/hierarchy.json');
    assert.ok([403,404].includes(archive.status()),'Private archive must be inaccessible');
  };
  const credentials=async action=>{
    const el=form(action);
    await el.locator('[name=email]').fill(email);
    await el.locator('[name=password]').fill(password);
    await submit(action);
  };
  try {
    await anonymous();
    await p.goto(base+'/pulse/#dashboard');
    await form('login').waitFor();
    await p.goto(base+'/pulse/');
    await header('login').waitFor();
    await header('register').click();
    console.log('PASS signed-out market denial, dashboard redirect and header entry');
    await p.locator('.pulse-auth aside a[href="#indicators"]').click();
    await p.locator('#indicators').waitFor();
    await p.waitForFunction(()=> {
      const top=document.querySelector('#indicators').getBoundingClientRect().top;
      return top>=0 && top<innerHeight/3;
    });
    await header('register').click();
    await credentials('register');
    await p.getByRole('link',{name:'skip to your dashboard'}).click();
    await rows.first().waitFor();
    await nav('preferences');
    console.log('PASS public sample return and optional preferences');
    const prefs={locations:'Italy',industries:'Automotive',interests:'Employment',objectives:'Compare markets',indicators:'Car registrations'};
    for(const [name,value] of Object.entries(prefs)) await form('preferences').locator('[name='+name+']').fill(value);
    await submit('preferences');
    await rows.first().waitFor();
    await p.locator('footer [data-session-link="explore"][href="/pulse/#dashboard"]').waitFor({state:'attached'});
    assert.ok(await rows.first().locator('.pmember-match').isVisible());
    assert.ok((await rows.first().locator('.pmember-source').innerText()).trim());
    assert.equal(await p.locator('a[download],a[href*=".xls" i],a[href*=".csv" i]').count(),0);
    console.log('PASS signup, preferences, ranked observations',await p.locator('[data-count]').innerText(), 'watch',await p.locator('.pmember-watch').count());
    const query=p.locator('.pmember-filters input[name=query]');
    await query.fill('smoke-'+randomUUID());
    assert.equal(await rows.count(),0);
    await query.fill('');
    const save=rows.first().locator('[data-save]');
    const id=await save.getAttribute('data-save');
    await save.click();
    await p.locator('[data-save][aria-pressed=true]').first().waitFor();
    await nav('saved');
    await p.getByRole('heading',{name:'Saved research',exact:true}).waitFor();
    assert.equal(await rows.count(),1);
    assert.equal(await save.getAttribute('data-save'),id);
    await nav('account');
    await form('logout').waitFor();
    await p.locator('[data-show-record]').click();
    const record=await p.locator('#account-record textarea').inputValue();
    assert.ok(record.includes(email) && record.includes(id) && !record.includes(password));
    assert.equal(await p.locator('a[download],a[href="/api/export"]').count(),0);
    const exported=await request.get(base+'/api/export');
    assert.equal(exported.status(),200);
    assert.equal(exported.headers()['content-disposition'],undefined);
    assert.match(exported.headers()['cache-control'],/no-store/);
    const {user}=await exported.json();
    assert.equal(user.email,email);
    assert.deepEqual(user.saved,[id]);
    for(const [key,value] of Object.entries(prefs))assert.deepEqual(user.preferences[key],[value]);
    console.log('PASS filter, save, account export');
    await submit('logout');
    await p.waitForURL(base+'/pulse/');
    await p.locator('footer [data-session-link="explore"][href="/pulse/"]').waitFor({state:'attached'});
    await anonymous();
    await p.goto(base+'/pulse/');
    await header('login').click();
    await p.setViewportSize({width:390,height:844});
    await form('login').waitFor();
    await width();
    await credentials('login');
    await rows.first().waitFor();
    await width();
    await nav('saved');
    await p.getByRole('heading',{name:'Saved research',exact:true}).waitFor();
    assert.equal(await save.getAttribute('data-save'),id);
    await width();
    console.log('PASS logout, login, persisted saved observation and phone layout');
    await nav('account');
    await form('logout').waitFor();
    await p.locator('.pmember-body summary').click();
    await form('delete').locator('[name=password]').fill(password);
    await submit('delete');
    await p.waitForURL(base+'/pulse/');
    await anonymous();
    assert.deepEqual(errors,[]);
    console.log('PASS test account deleted, access revoked');
  } catch(e) {
    console.log('Failure at',p.url(),await p.locator('.pmember [role=alert]').allTextContents());
    throw e;
  }
}

// Public charts only. Run independently of the authenticated suite, using the
// checked-in catalogs on the test host, never a browser request for the archive.
export async function runPublicPulseContract(page,base='http://127.0.0.1:5176',capture=async()=>{}) {
  assert.match(base,/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  const {readFileSync}=await import('node:fs');
  const catalog=id=>JSON.parse(readFileSync(new URL('../pulse/api/v1/countries/'+id+'.json',import.meta.url),'utf8')).catalog;
  const us=catalog('US'), it=catalog('IT');
  const chart=page.locator('.market-sample');
  const date=()=>chart.locator('time').getAttribute('datetime');
  const pin=()=>chart.locator('.preview-pin').getAttribute('aria-pressed');
  const slider=chart.getByRole('slider');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/pulse/api/v1/'))errors.push('Unexpected private request')});
  await page.goto(base+'/pulse/?indicator=vehicles&period=2026-09#indicators');
  await chart.waitFor();
  await page.evaluate(async()=>{await document.fonts.ready;document.querySelector('#indicators').scrollIntoView()});
  assert.equal(await date(),'2026-09');
  await slider.press('ArrowRight');
  assert.equal(await date(),'2026-10');
  await slider.press('Enter');
  assert.equal(await pin(),'true');
  await slider.hover({position:{x:2,y:12}});
  assert.equal(await date(),'2026-10');
  await slider.press('Escape');
  assert.equal(await pin(),'false');
  await slider.hover({position:{x:5,y:12}});
  assert.equal(await date(),'2025-11');
  await slider.press('End');
  for(const [id,data,prefix,from,to,count] of [
    ['vehicles',us,'BEA:MVSALES:US:LIGHT_SAAR:','2025-11','2026-10',12],
    ['gdp',it,'EUROSTAT:nama_10_gdp:IT:A:CP_MEUR:','2020','2025',6],
    ['households',it,'ISTAT:HH-CONSUMPTION:IT:MEAN:','2024','2025',2],
    ['food',it,'ISTAT:HH-CONSUMPTION:IT:FOOD:','2024','2025',2]
  ]) {
    const rows=data.filter(r=>r.id===prefix+r.date&&r.date>=from&&r.date<=to).sort((a,b)=>a.date.localeCompare(b.date));
    assert.equal(rows.length,count);
    await page.locator('[data-indicator="'+id+'"]').click();
    await chart.locator('summary').click();
    const table=chart.locator('tbody tr');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'open data table fits');
    assert.equal(await table.count(),count);
    const trace=chart.locator('.preview-trace');
    if (id==='vehicles')assert.equal((await trace.getAttribute('points')).split(' ').length,count);
    else assert.equal(await trace.count(),0);
    if(id==='gdp')assert.equal(await chart.locator('rect').count(),count);
    const value=s=>Number(s.replace(/[^0-9.]/g,''));
    const observations=rows.map(row=>row.valueNumeric);
    const low=id==='gdp'?0:Math.floor(2*Math.min(...observations))/2;
    const high=id==='gdp'?Math.ceil(Math.max(...observations)/500000)*500000:Math.ceil(2*Math.max(...observations))/2;
    for(let i=count-1;i>=0;i--){
      const r=rows[i];
      assert.ok(r.comparisonEligible);
      assert.equal(await date(),r.date);
      const cell=table.nth(i).locator('td');
      assert.equal(value(await cell.first().innerText()),id==='gdp'?Math.round(r.valueNumeric*1e6):r.valueNumeric);
      assert.equal(await chart.locator('.preview-credit small').textContent(),r.license.attribution);
      const selected=await chart.locator('strong').textContent();
      assert.equal(value(selected),id==='gdp'?Number((r.valueNumeric/1e6).toFixed(3)):r.valueNumeric);
      if (id==='vehicles') {
        const [x,y]=(await trace.getAttribute('points')).split(' ')[i].split(',').map(Number);
        assert.ok(Math.abs(x-100*i/(count-1))<.001);
        assert.ok(Math.abs(y-100*(high-r.valueNumeric)/(high-low))<.001);
      } else if(id==='gdp') {
        const bar=chart.locator('rect.selected');
        assert.equal(await bar.count(),1);
        const top=Number(await bar.getAttribute('y')), h=Number(await bar.getAttribute('height'));
        assert.ok(Math.abs(top+h-100)<.001 && Math.abs(h-100*r.valueNumeric/high)<.001);
      } else {
        const pair=chart.locator('.preview-pair button[aria-pressed=true]');
        assert.equal(value(await pair.locator('b').textContent()),r.valueNumeric);
        const share=await pair.locator('i').evaluate(el=>parseFloat(el.style.getPropertyValue('--share')));
        assert.ok(Math.abs(share-100*r.valueNumeric/Math.max(...observations))<.001);
        assert.ok((await chart.locator('.reading small').textContent()).includes('Estimate'));
      }
      const expected=i ? (100*(r.valueNumeric/rows[i-1].valueNumeric-1)).toFixed(2) : '';
      const actual=(await cell.last().textContent()).replace('−','-').replace('+','').replace('%','');
      assert.equal(actual,expected||'—');
      assert.equal(await chart.locator('.reading-change').isVisible(),!!i);
      if(i)await chart.getByRole('button',{name:'Previous reporting period'}).click();
    }
    await chart.locator('summary').click();
    for(let i=1;i<count;i++)await chart.getByRole('button',{name:'Next reporting period'}).click();
    assert.equal(await date(),to);
    assert.equal(new URL(page.url()).searchParams.get('period'),to);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await capture(id,page);
    if(await page.evaluate(()=>navigator.maxTouchPoints>0)) {
      const control=count>2?slider:chart.locator('.preview-pair button').first();
      await control.tap({position:{x:3,y:14}});
      assert.equal(await date(),from);
      assert.equal(await pin(),'true');
      await chart.locator('.preview-pin').click();
      assert.equal(await pin(),'false');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS public chart deep link, pointer, keyboard, pin, sources, 22 observations, tables and comparisons');
}
