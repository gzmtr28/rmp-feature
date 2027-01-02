const UPSTREAM = 'https://railmapgen.org';
const DEFAULT_ORIGIN = 'https://rmh100.com';

function allowOriginFor(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return DEFAULT_ORIGIN;
  if (
    origin === 'https://rmh100.com' ||
    origin === 'https://www.rmh100.com' ||
    origin === 'https://gzmtr28.github.io' ||
    origin === 'https://railmapgen.org' ||
    origin === 'https://railmapgen.github.io' ||
    origin.endsWith('.rmh100.pages.dev') ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  ) {
    return origin;
  }
  return DEFAULT_ORIGIN;
}

function corsHeaders(request) {
  const origin = allowOriginFor(request);
  const reqHeaders = request.headers.get('Access-Control-Request-Headers');
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': reqHeaders || 'authorization,content-type,accept',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

async function proxyApi(request, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const headers = new Headers();
  for (const [k, v] of request.headers) {
    const lk = k.toLowerCase();
    if (
      lk === 'host' ||
      lk === 'origin' ||
      lk === 'referer' ||
      lk === 'connection' ||
      lk === 'content-length' ||
      lk === 'accept-encoding' ||
      lk.startsWith('cf-') ||
      lk.startsWith('x-forwarded-')
    ) {
      continue;
    }
    headers.set(k, v);
  }
  headers.set(
    'User-Agent',
    request.headers.get('User-Agent') ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  );
  headers.set('Origin', 'https://railmapgen.org');
  headers.set('Referer', 'https://railmapgen.org/');

  const upstreamPath = url.pathname.replace(/^\/rmt-api/, '') || '/';
  const target = UPSTREAM + upstreamPath + url.search;

  let body;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body,
    redirect: 'manual',
  });

  const outHeaders = new Headers(upstream.headers);
  for (const k of [
    'access-control-allow-origin',
    'access-control-allow-credentials',
    'access-control-allow-headers',
    'access-control-allow-methods',
    'access-control-max-age',
  ]) {
    outHeaders.delete(k);
  }
  const cors = corsHeaders(request);
  for (const [k, v] of Object.entries(cors)) outHeaders.set(k, v);

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/rmt-api' || url.pathname.startsWith('/rmt-api/')) {
      try {
        return await proxyApi(request, url);
      } catch (err) {
        return new Response(
          JSON.stringify({ code: 502, message: 'Upstream proxy error', detail: String(err) }),
          {
            status: 502,
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders(request),
            },
          }
        );
      }
    }
    return env.ASSETS.fetch(request);
  },
};
