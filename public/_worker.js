// Cloudflare Pages Advanced Mode Worker
// -----------------------------------------------------------------------------
// 让 rmp-timeline-free 在纯静态部署（build 后上传 dist 到 Cloudflare Pages）时，
// 依然能通过【同源】方式加载 rmg-palette 调色板应用。
//
// 背景：调色板通过 iframe + BroadcastChannel 与主应用通信，BroadcastChannel
// 只能在同源文档之间工作。dist 内不含 rmg-palette，若直接请求同源
// /rmg-palette/ 会命中 public/404.html 的 GitHub Pages SPA 脚本，从而产生
// ?p=/&q=p=/~and~q=... 的无限重定向。
//
// 这里把 /rmg-palette/* 在 Cloudflare 边缘反向代理到官方 railmapgen.org，
// 浏览器看到的始终是同源地址，BroadcastChannel 正常，递归也随之消除。
// 其余所有路径仍交给 Cloudflare Pages 静态资源（env.ASSETS），行为不变。

const UPSTREAM_ORIGIN = 'https://railmapgen.org';

// 需要透传给上游的请求头；其余头（host、cookie、cf-* 等）不转发。
const PASS_REQUEST_HEADERS = ['accept', 'accept-language', 'accept-encoding', 'content-type', 'if-none-match'];

const isPalettePath = pathname => pathname === '/rmg-palette' || pathname.startsWith('/rmg-palette/');

async function handlePalette(request, url) {
    const targetUrl = new URL(url.pathname + url.search, UPSTREAM_ORIGIN);

    const requestHeaders = new Headers();
    for (const name of PASS_REQUEST_HEADERS) {
        const value = request.headers.get(name);
        if (value !== null) requestHeaders.set(name, value);
    }

    const upstreamResponse = await fetch(targetUrl.toString(), {
        method: request.method,
        headers: requestHeaders,
        redirect: 'follow',
    });

    // 原样透传响应体与响应头（保留正确的 Content-Type，确保 module 脚本可执行）。
    return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers: upstreamResponse.headers,
    });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (isPalettePath(url.pathname)) {
            try {
                return await handlePalette(request, url);
            } catch (error) {
                return new Response('Bad Gateway: failed to reach upstream rmg-palette.', {
                    status: 502,
                    headers: { 'content-type': 'text/plain; charset=UTF-8' },
                });
            }
        }

        // 非调色板请求：交给 Cloudflare Pages 静态资源（含 index.html、assets、404.html 回退）。
        return env.ASSETS.fetch(request);
    },
};
