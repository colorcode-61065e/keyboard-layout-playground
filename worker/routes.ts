// How the Worker (index.ts) answers the requests that reach it. See index.ts for which requests those are.
// index.ts exports only the handler: Cloudflare reads every export of a Worker's main module as an entrypoint.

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

/** The answer to a request that reached the Worker: a request for a path that is not a file in dist/. */
export function answer(request: Request, env: Env): Promise<Response> | Response {
  return looksLikeFile(new URL(request.url).pathname) ? notFound() : appHtml(request, env)
}
