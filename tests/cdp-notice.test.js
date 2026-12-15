import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCdpNoticeManager, defaultPortFiles } from '../sidecars/wallpaper_engine/cdp_notice.mjs'
import { defaultProductRoots, createComposerOriginResolver, isValidWorkbenchTarget } from '../sidecars/wallpaper_engine/cdp_injector.mjs'

test('defaultPortFiles resolves overridden AGY_PORT_FILE and APPDATA paths', () => {
  const overrideList = defaultPortFiles({
    AGY_PORT_FILE: 'C:\\Custom\\DevToolsActivePort'
  })
  assert.deepEqual(overrideList, ['C:\\Custom\\DevToolsActivePort'])

  const stdList = defaultPortFiles({
    APPDATA: 'C:\\Users\\Demo\\AppData\\Roaming'
  })
  assert.ok(stdList.some(p => p.endsWith('DevToolsActivePort')))
  assert.ok(stdList[0].includes('Demo'))
})

test('createCdpNoticeManager tracks shortcut fix state transitions', async () => {
  let step = 'scan'
  const mgr = createCdpNoticeManager({
    platform: 'win32',
    shortcutDirectories: ['C:\\FakeDesktop'],
    execFileImpl: (_file, _args, _opts, cb) => {
      if (step === 'scan') cb(null, 'missing\n')
      else cb(null, 'ok,1,0,1\n')
    }
  })

  const state1 = await mgr.checkShortcuts()
  assert.equal(state1, 'missing')
  assert.equal(mgr.info('missing').canFixShortcut, true)

  step = 'fix'
  const fixed = await mgr.fixShortcuts()
  assert.equal(fixed.ok, true)
  assert.equal(fixed.updated, 1)
  assert.equal(mgr.info('ok').canFixShortcut, false)
})

test('defaultProductRoots resolves sidecar_data parent for composer hub verification', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'agy-skins-roots-'))
  let seenToken = ''
  const server = createServer((req, res) => {
    seenToken = String(req.headers['x-codeium-csrf-token'] || '')
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end('{}')
  })

  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    const productRoot = join(tmp, 'antigravity')
    const dataDir = join(productRoot, 'sidecar_data', 'agy-skins', 'wallpaper_engine', 'data')
    const daemonDir = join(productRoot, 'daemon')
    mkdirSync(dataDir, { recursive: true })
    mkdirSync(daemonDir, { recursive: true })
    writeFileSync(
      join(daemonDir, `hub_${port}.json`),
      JSON.stringify({ httpPort: port, httpsPort: 4370, pid: process.pid }),
      'utf8'
    )

    const env = {
      ANTIGRAVITY_EXECUTABLE_DATA_DIR: dataDir,
      ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${port}`,
      ANTIGRAVITY_CSRF_TOKEN: 'csrf-test-token'
    }

    const roots = defaultProductRoots(env)
    assert.equal(roots[0], productRoot)

    const resolveOrigin = createComposerOriginResolver(roots, env)
    const origins = await resolveOrigin()
    assert.deepEqual(origins, [
      `http://127.0.0.1:${port}`,
      `http://localhost:${port}`,
      'https://127.0.0.1:4370',
      'https://localhost:4370'
    ])
    assert.equal(seenToken, 'csrf-test-token')
  } finally {
    await new Promise(resolve => server.close(resolve))
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('observe(missing) triggers checkShortcuts and auto-runs fixShortcuts once when missing', async () => {
  let scanCount = 0
  let fixCount = 0
  const mgr = createCdpNoticeManager({
    platform: 'win32',
    shortcutDirectories: ['C:\\FakeStartMenu'],
    execFileImpl: (_file, args, _opts, cb) => {
      const cmd = String(args?.[args.length - 1] || '')
      if (cmd.includes('$updated = 0')) {
        fixCount++
        cb(null, 'ok,1,0,1\n')
      } else {
        scanCount++
        cb(null, 'missing\n')
      }
    }
  })

  mgr.observe('missing')
  await new Promise(r => setTimeout(r, 25))
  mgr.observe('missing')
  await new Promise(r => setTimeout(r, 25))

  assert.equal(scanCount, 1)
  assert.equal(fixCount, 1)
  assert.equal(mgr.info('missing').shortcutState, 'ok')
  assert.equal(mgr.info('missing').canFixShortcut, false)
})

test('createComposerOriginResolver and isValidWorkbenchTarget support Antigravity 2.40 HTTP hubs and legacy HTTPS hubs', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'agy-skins-http-hub-'))
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end('{}')
  })

  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    const productRoot = join(tmp, 'antigravity')
    const daemonDir = join(productRoot, 'daemon')
    mkdirSync(daemonDir, { recursive: true })
    // Hub without httpsPort (HTTP-only Antigravity 2.40+ hub)
    writeFileSync(
      join(daemonDir, `hub_${port}.json`),
      JSON.stringify({ httpPort: port, pid: process.pid }),
      'utf8'
    )

    const env = {
      ANTIGRAVITY_LS_ADDRESS: `127.0.0.1:${port}`,
      ANTIGRAVITY_CSRF_TOKEN: 'csrf-http-only'
    }
    const resolveOrigin = createComposerOriginResolver([productRoot], env)
    const origins = await resolveOrigin()
    assert.deepEqual(origins, [`http://127.0.0.1:${port}`, `http://localhost:${port}`])

    const wsOrigin = 'ws://127.0.0.1:14312'
    const mkTarget = (id, url, wsUrl = `${wsOrigin}/devtools/page/${id}`) => ({
      id,
      type: 'page',
      url,
      webSocketDebuggerUrl: wsUrl
    })

    // Accepts HTTP httpPort target (Antigravity 2.40+)
    assert.equal(isValidWorkbenchTarget(mkTarget('p1', `http://127.0.0.1:${port}/c/123`), origins, wsOrigin), true)
    assert.equal(isValidWorkbenchTarget(mkTarget('p2', `http://localhost:${port}/c/123`), origins, wsOrigin), true)
    // Accepts legacy HTTPS httpsPort target when present
    const dualOrigins = [...origins, 'https://127.0.0.1:4370', 'https://localhost:4370']
    assert.equal(isValidWorkbenchTarget(mkTarget('p3', 'https://127.0.0.1:4370/c/123'), dualOrigins, wsOrigin), true)
    // Rejects foreign ports, hosts, or mismatched wsOrigin
    assert.equal(isValidWorkbenchTarget(mkTarget('p4', `http://127.0.0.1:${port + 1}/c/123`), dualOrigins, wsOrigin), false)
    assert.equal(isValidWorkbenchTarget(mkTarget('p5', `http://example.com:${port}/c/123`), dualOrigins, wsOrigin), false)
    assert.equal(isValidWorkbenchTarget(mkTarget('p6', `http://127.0.0.1:${port}/c/123`, `ws://127.0.0.1:9999/devtools/page/p6`), dualOrigins, wsOrigin), false)
    // Standalone null allows localhost HTTP/HTTPS
    assert.equal(isValidWorkbenchTarget(mkTarget('p7', `http://127.0.0.1:${port + 99}/c/123`), null, wsOrigin), true)
  } finally {
    await new Promise(resolve => server.close(resolve))
    rmSync(tmp, { recursive: true, force: true })
  }
})
