// The Worker in front of the static assets (wrangler.jsonc). Cloudflare serves every file in dist/ without it,
// and answers a page opened in the browser (Sec-Fetch-Mode: navigate) at a path that is not a file with
// index.html, as not_found_handling is single-page-application. Only the other requests for a path that is not a
// file reach this Worker: a script, style sheet or font asking for a file that is not there, and a request without
// Sec-Fetch- headers (a crawler or a link preview).
//
// - A path that looks like a file gets a 404 that no cache keeps, not the app's HTML: a browser must not keep
//   HTML under the name of a script or a font (public/_headers may keep /assets/ for a year).
// - Any other path gets index.html, as without the Worker: the app resolves the path itself (/apps/klp,
//   /layout-sandbox, an unknown path), so an earlier Playground URL does not become a 404 for a crawler.

/** The Workers static assets binding ("assets.binding" in wrangler.jsonc). */
export interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
}

/** Says which branch of this Worker answered, so a check can tell its answers from the static ones. */
export const WORKER_HEADER = 'X-KLP-Worker'

/** Whether `pathname` asks for a file: under /assets/ or /fonts/, or its last segment ends in an extension. */
export function looksLikeFile(pathname: string): boolean {
  return pathname.startsWith('/assets/') || pathname.startsWith('/fonts/') || /\/[^/]*\.[A-Za-z0-9]+$/.test(pathname)
}

export function notFound(): Response {
  return new Response('Not found\n', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', [WORKER_HEADER]: 'not-found' },
  })
}

/** index.html, as the static assets answer "/" (asking for /index.html itself would redirect to /). */
export async function appHtml(request: Request, env: Env): Promise<Response> {
  const response = await env.ASSETS.fetch(new Request(new URL('/', request.url), {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: request.headers,
  }))
  const answer = new Response(response.body, response)
  answer.headers.set(WORKER_HEADER, 'app')
  return answer
}

export default {
  fetch(request: Request, env: Env): Promise<Response> | Response {
    return looksLikeFile(new URL(request.url).pathname) ? notFound() : appHtml(request, env)
  },
}
