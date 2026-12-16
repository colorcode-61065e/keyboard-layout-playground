import { describe, expect, it, vi } from 'vitest'
import worker from './index'
import * as entry from './index'
import { WORKER_HEADER, looksLikeFile } from './routes'
import type { Env } from './routes'

const INDEX_HTML = '<!doctype html><title>Keyboard Layout Playground</title>'

/** An ASSETS binding that answers "/" with index.html and records what it was asked. */
function assets() {
  const asked: Request[] = []
  const env: Env = {
    ASSETS: {
      fetch: vi.fn(async (request: Request) => {
        asked.push(request)
        return new URL(request.url).pathname === '/'
          ? new Response(request.method === 'HEAD' ? null : INDEX_HTML, {
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: '"abc"' },
          })
          : new Response('unexpected', { status: 500 })
      }),
    },
  }
  return { env, asked }
}

const answer = (path: string, init?: RequestInit) => {
  const { env, asked } = assets()
  return { response: worker.fetch(new Request('https://klp.example' + path, init), env), asked }
}

describe('looksLikeFile', () => {
  it.each([
    '/assets/missing-AbCd1234.js', '/assets/', '/assets/sub/x', '/fonts/legend/m-plus-1p-400/missing.0000000000.woff2', '/fonts/x',
    '/no-such-file.txt', '/favicon.ico', '/robots.txt', '/apps/klp/app.webmanifest', '/x/y.JSON',
  ])('%s is a file', path => expect(looksLikeFile(path)).toBe(true))

  it.each([
    '/', '/apps/klp', '/apps/klp/', '/layout-sandbox', '/layout-playground', '/unknown', '/unknown/deep/path',
    '/guide', '/toml-editor', '/v1.2/', '/assets', '/fonts', '/a.b/c', '/file.', '/.',
  ])('%s is not a file', path => expect(looksLikeFile(path)).toBe(false))
})

describe('the Worker', () => {
  it('exports only its handler: Cloudflare takes every export of the main module as an entrypoint', () => {
    expect(Object.keys(entry)).toEqual(['default'])
  })

  it.each(['/assets/missing-AbCd1234.js', '/fonts/legend/m-plus-1p-400/missing.0000000000.woff2', '/no-such-file.txt'])(
    'answers a missing file %s with a short 404 that no cache keeps, without asking the assets', async path => {
      const { response, asked } = answer(path + '?v=1')
      const result = await response
      expect(result.status).toBe(404)
      expect(result.headers.get('Cache-Control')).toBe('no-store')
      expect(result.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
      expect(result.headers.get(WORKER_HEADER)).toBe('not-found')
      expect(await result.text()).toBe('Not found\n')
      expect(asked).toHaveLength(0)
    })

  it.each(['/apps/klp', '/apps/klp/', '/layout-sandbox', '/layout-playground', '/unknown', '/unknown/deep/path?q=1'])(
    'answers %s with index.html (200), as the static assets would', async path => {
      const { response, asked } = answer(path)
      const result = await response
      expect(result.status).toBe(200)
      expect(result.headers.get('Content-Type')).toBe('text/html; charset=utf-8')
      expect(result.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate')
      expect(result.headers.get('ETag')).toBe('"abc"')
      expect(result.headers.get(WORKER_HEADER)).toBe('app')
      expect(await result.text()).toBe(INDEX_HTML)
      expect(asked.map(request => [new URL(request.url).pathname, new URL(request.url).search, request.method])).toEqual([['/', '', 'GET']])
    })

  it('keeps HEAD and the request headers (such as If-None-Match) when asking for index.html', async () => {
    const { response, asked } = answer('/apps/klp', { method: 'HEAD', headers: { 'If-None-Match': '"abc"' } })
    expect((await response).status).toBe(200)
    expect(asked[0].method).toBe('HEAD')
    expect(asked[0].headers.get('If-None-Match')).toBe('"abc"')
  })

  it('asks for index.html with GET whatever the method', async () => {
    const { response, asked } = answer('/unknown', { method: 'POST', body: 'x' })
    expect((await response).status).toBe(200)
    expect(asked[0].method).toBe('GET')
  })
})
