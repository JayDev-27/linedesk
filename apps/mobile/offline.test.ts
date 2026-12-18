import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const html = readFileSync(new URL('./www/offline.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
assert.ok(script)

test('the iOS offline page dismisses the launch splash without the hosted app', () => {
  let hidden = false
  const retry = { onclick: () => {} }
  const location = { href: '' }
  const Capacitor = {
    getPlatform: () => 'ios',
    getServerUrl: () => 'https://example.org/',
    Plugins: {
      SplashScreen: {
        hide: () => {
          hidden = true
        },
      },
    },
  }
  const window = { addEventListener() {} }
  const context = {
    setInterval() {},
    navigator: { language: 'en' },
    location,
    document: { getElementById: () => retry },
  }
  runInNewContext(script, { ...context, window: { ...window, Capacitor } })
  assert.ok(hidden)
  retry.onclick()
  assert.equal(location.href, 'https://example.org/')
  // Android can serve the same fallback without a Capacitor bridge.
  runInNewContext(script, { ...context, window })
})
