// Cloudflare Pages Function: no account data or catalog files are stored at the edge.
// The Railway API is reachable only with the server-side shared secret.
export async function onRequest({ request, env }) {
  const incoming = new URL(request.url);
  if (!incoming.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
  const base = env.PULSE_BACKEND_URL;
  const secret = env.PULSE_EDGE_SECRET;
  if (typeof base !== 'string' || typeof secret !== 'string' || secret.length < 32) {
    return new Response('Account service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  let upstream;
  try {
    upstream = new URL(base);
    if (upstream.protocol !== 'https:' || upstream.pathname !== '/' || upstream.search || upstream.hash || upstream.username || upstream.password) {
      throw new Error('Invalid backend URL');
    }
  } catch {
    return new Response('Account service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const origin = request.headers.get('Origin');
  if (origin && origin !== incoming.origin) {
    return new Response('Same-origin requests only', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  upstream.pathname = incoming.pathname;
  upstream.search = incoming.search;
  const headers = new Headers(request.headers);
  for (const name of ['host', 'forwarded', 'x-forwarded-for', 'x-forwarded-host',
    'x-forwarded-proto', 'x-pulse-edge-secret', 'x-pulse-client-ip', 'x-pulse-public-origin']) {
    headers.delete(name);
  }
  headers.set('X-Pulse-Edge-Secret', secret);
  headers.set('X-Pulse-Public-Origin', incoming.origin);
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) headers.set('X-Pulse-Client-IP', ip);
  try {
    const response = await fetch(new Request(upstream.toString(), {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual'
    }));
    const outHeaders = new Headers(response.headers);
    outHeaders.set('Cache-Control', 'private, no-store');
    outHeaders.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers: outHeaders });
  } catch {
    return new Response(JSON.stringify({ error: 'Account service unavailable' }), {
      status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
}
