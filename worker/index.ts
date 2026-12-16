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

import { answer } from './routes'
import type { Env } from './routes'

export default {
  fetch: (request: Request, env: Env) => answer(request, env),
}
