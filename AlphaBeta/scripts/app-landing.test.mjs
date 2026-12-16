import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../platform/ui/app.js', import.meta.url), 'utf8')
const ID = 'ab'.repeat(24)

// Run the dashboard script against a stub DOM and report where it navigates.
async function landing({hostname, port, cookie, projects}) {
  const dummy = new Proxy(function () {}, {get: (_, key) => key === Symbol.toPrimitive ? () => '' : key === 'length' ? 0 : key === Symbol.iterator ? function* () {} : dummy, apply: () => dummy, set: () => true})
  const replaced = []
  const sandbox = {
    document: {cookie, querySelector: () => dummy, getElementById: () => dummy, querySelectorAll: () => [], createElement: () => dummy, title: '', addEventListener() {}},
    location: {hostname, port, hash: '', search: '', replace: url => replaced.push(url), assign: url => replaced.push(url)},
    window: {addEventListener() {}, scrollTo() {}},
    history: {replaceState() {}},
    requestAnimationFrame() {},
    fetch: async () => ({status: 200, ok: true, json: async () => projects}),
    console, crypto, URL, URLSearchParams, FormData, setTimeout, clearTimeout,
  }
  vm.runInNewContext(source, sandbox)
  await new Promise(resolve => setTimeout(resolve, 20))
  return replaced
}

test('the saved Builder project opens on any hostname, not only app.alphabeta.localhost', async () => {
  for (const hostname of ['app.alphabeta.localhost', 'builder.example.test', 'localhost']) {
    const replaced = await landing({hostname, port: '9970', cookie: 'a=b; alphabeta_builder_9970=' + ID, projects: [{projectId: ID}]})
    assert.deepEqual(replaced, ['/editor/' + ID], hostname)
  }
})

test('no redirect without the port cookie or when the project is not in the account', async () => {
  assert.deepEqual(await landing({hostname: 'builder.example.test', port: '9970', cookie: 'a=b', projects: [{projectId: ID}]}), [])
  assert.deepEqual(await landing({hostname: 'builder.example.test', port: '9970', cookie: 'alphabeta_builder_9970=' + ID, projects: [{projectId: 'cd'.repeat(24)}]}), [])
  assert.deepEqual(await landing({hostname: 'builder.example.test', port: '9971', cookie: 'alphabeta_builder_9970=' + ID, projects: [{projectId: ID}]}), [])
})
