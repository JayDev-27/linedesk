import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')

function loadOfflineScript(htmlPath: string, opts: { search?: string; capacitorUrl?: string; hidden?: boolean }) {
  const html = readFileSync(resolve(root, htmlPath), 'utf8')
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.ok(script, `expected inline script in ${htmlPath}`)

  const elements = {
    title: { textContent: '', onclick: null as (() => void) | null },
    text: { textContent: '', onclick: null as (() => void) | null },
    retry: { textContent: '', onclick: null as (() => void) | null },
  }
  const listeners = new Map<string, Array<() => void>>()
  let intervalFn: (() => void) | null = null
  let intervalMs: number | null = null
  const navigations: string[] = []

  const location = {
    search: opts.search ?? '',
    get href() {
      return navigations.at(-1) ?? ''
    },
    set href(url: string) {
      navigations.push(url)
    },
  }
  const document = {
    hidden: opts.hidden ?? false,
    documentElement: { lang: 'en' },
    getElementById: (id: string) => elements[id as keyof typeof elements],
  }
  const window = {
    Capacitor: opts.capacitorUrl === undefined ? undefined : { getServerUrl: () => opts.capacitorUrl },
    addEventListener: (event: string, fn: () => void) => {
      const list = listeners.get(event) ?? []
      list.push(fn)
      listeners.set(event, list)
    },
  }

  vm.runInNewContext(script, {
    URLSearchParams,
    navigator: { language: 'en-US' },
    document,
    location,
    window,
    setInterval: (fn: () => void, ms: number) => {
      intervalFn = fn
      intervalMs = ms
      return 1
    },
  })

  return {
    elements,
    document,
    navigations,
    intervalMs,
    triggerOnline: () => listeners.get('online')?.forEach(fn => fn()),
    tick: () => intervalFn?.(),
  }
}

test('desktop offline page retries on button click, online event, and 30s visible timer only', () => {
  const ctx = loadOfflineScript('apps/desktop/static/offline.html', { search: '?server=https://app.linedesk.ai' })
  assert.equal(ctx.intervalMs, 30000)

  ctx.elements.retry.onclick?.()
  ctx.triggerOnline()
  ctx.document.hidden = true
  ctx.tick()
  ctx.document.hidden = false
  ctx.tick()

  assert.deepEqual(ctx.navigations, [
    'https://app.linedesk.ai/',
    'https://app.linedesk.ai/',
    'https://app.linedesk.ai/',
  ])
})

test('desktop offline page rejects non-origin server query values', () => {
  const ctx = loadOfflineScript('apps/desktop/static/offline.html', { search: '?server=javascript:alert(1)' })
  ctx.elements.retry.onclick?.()
  ctx.triggerOnline()
  ctx.tick()
  assert.deepEqual(ctx.navigations, [])
})

test('mobile offline page retries on button click, online event, and 30s visible timer only', () => {
  const ctx = loadOfflineScript('apps/mobile/www/offline.html', { capacitorUrl: 'https://m.linedesk.ai' })
  assert.equal(ctx.intervalMs, 30000)

  ctx.elements.retry.onclick?.()
  ctx.triggerOnline()
  ctx.document.hidden = true
  ctx.tick()
  ctx.document.hidden = false
  ctx.tick()

  assert.deepEqual(ctx.navigations, ['https://m.linedesk.ai', 'https://m.linedesk.ai', 'https://m.linedesk.ai'])

  const fallbackCtx = loadOfflineScript('apps/mobile/www/offline.html', {})
  fallbackCtx.triggerOnline()
  assert.deepEqual(fallbackCtx.navigations, ['/'])
})
