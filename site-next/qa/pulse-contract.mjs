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
    assert.match(await rows.first().locator('a').first().getAttribute('href'),/^https:\/\//);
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
    const exported=await request.get(base+'/api/export');
    assert.equal(exported.status(),200);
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
