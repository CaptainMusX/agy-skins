import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DEFAULT_REPO,
  parseSemver,
  compareVersions,
  isAllowedGithubUrl,
  checkForUpdates,
  createUpdateManager
} from '../sidecars/wallpaper_engine/updater.mjs'

function mockResponse({ status = 200, url = '', headers = {}, body = '' } = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
  const hdrs = new Headers(headers)
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    headers: hdrs,
    body: { cancel: async () => {} },
    text: async () => buf.toString('utf8'),
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  }
}

test('parseSemver and compareVersions compare release and prerelease versions accurately', () => {
  assert.equal(parseSemver('v2.3.0')?.version, '2.3.0')
  assert.equal(parseSemver('2.3.0-01'), null)
  assert.equal(compareVersions('2.4.0', '2.3.0'), 1)
  assert.equal(compareVersions('v2.3.0', '2.3.0'), 0)
  assert.equal(compareVersions('2.2.9', '2.3.0'), -1)
  assert.equal(compareVersions('2.3.0-beta.2', '2.3.0-beta.1'), 1)
  assert.equal(compareVersions('2.3.0', '2.3.0-beta.1'), 1)
  assert.equal(compareVersions('invalid', '2.3.0'), null)
})

test('isAllowedGithubUrl strictly permits only CaptainMusX/agy-skins GitHub origins and CDN assets', () => {
  assert.equal(isAllowedGithubUrl('https://api.github.com/repos/CaptainMusX/agy-skins/releases/latest'), true)
  assert.equal(isAllowedGithubUrl('https://github.com/CaptainMusX/agy-skins/archive/refs/tags/v2.3.0.zip'), true)
  assert.equal(isAllowedGithubUrl('https://codeload.github.com/CaptainMusX/agy-skins/zip/refs/tags/v2.3.0'), true)
  assert.equal(isAllowedGithubUrl('https://raw.githubusercontent.com/CaptainMusX/agy-skins/main/plugin.json'), true)
  assert.equal(isAllowedGithubUrl('https://objects.githubusercontent.com/github-production-release-asset-1/test.zip'), true)

  assert.equal(isAllowedGithubUrl('http://github.com/CaptainMusX/agy-skins/releases'), false)
  assert.equal(isAllowedGithubUrl('https://evil.example.com/CaptainMusX/agy-skins/v2.3.0.zip'), false)
  assert.equal(isAllowedGithubUrl('https://api.github.com/repos/other/repo/releases/latest'), false)
  assert.equal(isAllowedGithubUrl('https://github.com/other/repo/archive/refs/heads/main.zip'), false)
  assert.equal(isAllowedGithubUrl('https://user:pass@github.com/CaptainMusX/agy-skins/releases'), false)
  assert.equal(isAllowedGithubUrl('https://github.com:8443/CaptainMusX/agy-skins/releases'), false)
})

test('checkForUpdates resolves release API, 404 branch fallback, 429 web fallback, and branch ahead of release', async () => {
  // 1. Release API available
  const res1 = await checkForUpdates({
    currentVersion: '2.3.0',
    fetcher: async () => mockResponse({
      status: 200,
      body: {
        tag_name: 'v2.4.0',
        html_url: 'https://github.com/CaptainMusX/agy-skins/releases/tag/v2.4.0',
        body: 'Added cool features',
        published_at: '2026-12-26T00:00:00Z'
      }
    })
  })
  assert.equal(res1.status, 'available')
  assert.equal(res1.source, 'release')
  assert.equal(res1.version, '2.4.0')
  assert.equal(res1.canInstall, true)

  // 2. Release API 404 -> falls back to main/plugin.json
  const res2 = await checkForUpdates({
    currentVersion: '2.3.0',
    fetcher: async url => {
      if (url.includes('api.github.com')) return mockResponse({ status: 404 })
      if (url.includes('raw.githubusercontent.com')) {
        return mockResponse({ status: 200, body: { name: 'agy-skins', version: '2.4.1' } })
      }
      return mockResponse({ status: 500 })
    }
  })
  assert.equal(res2.status, 'available')
  assert.equal(res2.source, 'branch')
  assert.equal(res2.version, '2.4.1')
  assert.match(res2.downloadUrl, /refs\/heads\/main\.zip$/)

  // 3. Release API 429 -> web HEAD redirect fallback
  const res3 = await checkForUpdates({
    currentVersion: '2.3.0',
    fetcher: async (url, opts) => {
      if (url.includes('api.github.com')) return mockResponse({ status: 429 })
      if (opts?.method === 'HEAD' && url.includes('/releases/latest')) {
        return mockResponse({
          status: 302,
          headers: { location: 'https://github.com/CaptainMusX/agy-skins/releases/tag/v2.5.0' }
        })
      }
      return mockResponse({ status: 404 })
    }
  })
  assert.equal(res3.status, 'available')
  assert.equal(res3.source, 'release')
  assert.equal(res3.version, '2.5.0')

  // 4. Release current (2.3.0) but branch main/plugin.json is newer (2.3.1)
  const res4 = await checkForUpdates({
    currentVersion: '2.3.0',
    fetcher: async url => {
      if (url.includes('api.github.com')) {
        return mockResponse({ status: 200, body: { tag_name: 'v2.3.0', body: '' } })
      }
      if (url.includes('raw.githubusercontent.com')) {
        return mockResponse({ status: 200, body: { name: 'agy-skins', version: '2.3.1' } })
      }
      return mockResponse({ status: 404 })
    }
  })
  assert.equal(res4.status, 'available')
  assert.equal(res4.source, 'branch')
  assert.equal(res4.version, '2.3.1')
})

function writeFakeReleaseTree(rootDir, version, { withJunctionLink = false } = {}) {
  const pkgRoot = join(rootDir, `agy-skins-v${version}`)
  mkdirSync(join(pkgRoot, 'sidecars', 'wallpaper_engine', 'dist'), { recursive: true })
  mkdirSync(join(pkgRoot, 'assets'), { recursive: true })
  mkdirSync(join(pkgRoot, 'skills', 'agy-skins'), { recursive: true })
  mkdirSync(join(pkgRoot, 'src', 'shared'), { recursive: true })
  mkdirSync(join(pkgRoot, 'third_party'), { recursive: true })
  writeFileSync(join(pkgRoot, 'plugin.json'), JSON.stringify({ name: 'agy-skins', version }), 'utf8')
  writeFileSync(join(pkgRoot, 'package.json'), JSON.stringify({ name: 'agy-skins', version }), 'utf8')
  writeFileSync(join(pkgRoot, 'sidecars', 'wallpaper_engine', 'server.mjs'), '// server\n', 'utf8')
  writeFileSync(join(pkgRoot, 'sidecars', 'wallpaper_engine', 'dist', 'runtime.js'), `// runtime ${version}\n`, 'utf8')
  writeFileSync(join(pkgRoot, 'sidecars', 'wallpaper_engine', 'dist', 'panel.js'), `// panel ${version}\n`, 'utf8')
  writeFileSync(join(pkgRoot, 'sidecars', 'wallpaper_engine', 'dist', 'panel.css'), `/* css ${version} */\n`, 'utf8')
  writeFileSync(join(pkgRoot, 'assets', 'logo.svg'), '<svg/>', 'utf8')
  writeFileSync(join(pkgRoot, 'skills', 'agy-skins', 'SKILL.md'), '# skill', 'utf8')
  writeFileSync(join(pkgRoot, 'src', 'shared', 'i18n.js'), '// i18n', 'utf8')
  if (withJunctionLink) {
    const targetDir = join(pkgRoot, 'assets')
    const linkDir = join(pkgRoot, 'third_party', 'bad-link')
    symlinkSync(targetDir, linkDir, 'junction')
  }
}

test('createUpdateManager caches checks, supports dismiss, protects .git checkout, and hot-installs safely', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'agy-updater-mgr-'))
  const dataDir = join(scratch, 'data')
  const pluginRoot = join(scratch, 'plugin')
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(pluginRoot, { recursive: true })
  writeFileSync(join(pluginRoot, 'plugin.json'), JSON.stringify({ name: 'agy-skins', version: '2.3.0' }), 'utf8')

  try {
    let apiCalls = 0
    let clock = 10_000
    const fetcher = async url => {
      if (url.includes('api.github.com')) {
        apiCalls++
        return mockResponse({
          status: 200,
          body: {
            tag_name: 'v2.4.0',
            html_url: `https://github.com/${DEFAULT_REPO.owner}/${DEFAULT_REPO.repo}/releases/tag/v2.4.0`,
            body: 'Release 2.4.0 notes'
          }
        })
      }
      if (url.includes('archive/refs/tags/v2.4.0.zip')) {
        return mockResponse({
          status: 302,
          headers: { location: 'https://codeload.github.com/CaptainMusX/agy-skins/zip/refs/tags/v2.4.0' }
        })
      }
      if (url.includes('codeload.github.com')) {
        return mockResponse({ status: 200, body: Buffer.from('PK-FAKE-ZIP') })
      }
      return mockResponse({ status: 404 })
    }

    const mgr = createUpdateManager({
      dataDir,
      pluginRoot,
      currentVersion: '2.3.0',
      fetcher,
      now: () => clock,
      extractArchive: async (_zip, dest) => writeFakeReleaseTree(dest, '2.4.0')
    })

    // First check calls network
    const snap1 = await mgr.checkNow({ force: false })
    assert.equal(snap1.status, 'available')
    assert.equal(snap1.version, '2.4.0')
    assert.equal(apiCalls, 1)

    // Within 12h TTL force=false uses cache
    clock += 60_000
    await mgr.checkNow({ force: false })
    assert.equal(apiCalls, 1)

    // force=true refreshes
    await mgr.checkNow({ force: true })
    assert.equal(apiCalls, 2)

    // Dismiss persists and clears once upgraded
    const dismissed = mgr.dismiss('2.4.0')
    assert.equal(dismissed.dismissedVersion, '2.4.0')

    // Hot install runs and replaces pluginRoot cleanly
    const started = await mgr.startInstall({ expectedVersion: '2.4.0' })
    assert.equal(started.started, true)
    await started.done

    const postSnap = mgr.getSnapshot()
    assert.equal(postSnap.installState.status, 'completed')
    assert.equal(existsSync(join(pluginRoot, '.update-in-progress')), false)
    const installedManifest = JSON.parse(readFileSync(join(pluginRoot, 'plugin.json'), 'utf8'))
    assert.equal(installedManifest.version, '2.4.0')

    // New manager instance at 2.4.0 normalizes status to current and clears stale dismiss/completed state
    const upgradedMgr = createUpdateManager({
      dataDir,
      pluginRoot,
      currentVersion: '2.4.0',
      fetcher
    })
    const upSnap = upgradedMgr.getSnapshot()
    assert.equal(upSnap.status, 'current')
    assert.equal(upSnap.dismissedVersion, '')
    assert.equal(upSnap.installState.status, 'idle')

    // .git dev checkout guard
    mkdirSync(join(pluginRoot, '.git'), { recursive: true })
    assert.equal(upgradedMgr.getSnapshot().isDevCheckout, true)
    assert.equal(upgradedMgr.getSnapshot().canInstall, false)
    await assert.rejects(() => upgradedMgr.startInstall({}), /\.git development checkout/)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('createUpdateManager rejects archives containing symlinks or junctions', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'agy-updater-sym-'))
  const dataDir = join(scratch, 'data')
  const pluginRoot = join(scratch, 'plugin')
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(pluginRoot, { recursive: true })
  writeFileSync(join(pluginRoot, 'plugin.json'), JSON.stringify({ name: 'agy-skins', version: '2.3.0' }), 'utf8')

  try {
    const mgr = createUpdateManager({
      dataDir,
      pluginRoot,
      currentVersion: '2.3.0',
      fetcher: async url => {
        if (url.includes('api.github.com')) {
          return mockResponse({ status: 200, body: { tag_name: 'v2.4.0', body: '' } })
        }
        return mockResponse({ status: 200, body: Buffer.from('PK-FAKE') })
      },
      extractArchive: async (_zip, dest) => writeFakeReleaseTree(dest, '2.4.0', { withJunctionLink: true })
    })
    const started = await mgr.startInstall({ expectedVersion: '2.4.0' })
    await started.done
    const snap = mgr.getSnapshot()
    assert.equal(snap.installState.status, 'failed')
    assert.match(snap.installState.error, /symbolic link/i)
    const installedManifest = JSON.parse(readFileSync(join(pluginRoot, 'plugin.json'), 'utf8'))
    assert.equal(installedManifest.version, '2.3.0')
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
