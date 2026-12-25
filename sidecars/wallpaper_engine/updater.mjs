import { execFile } from 'node:child_process'
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import tls from 'node:tls'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const DEFAULT_REPO = Object.freeze({ owner: 'CaptainMusX', repo: 'agy-skins' })
const CHECK_TIMEOUT_MS = 15_000
const DOWNLOAD_TIMEOUT_MS = 90_000
const MAX_JSON_BYTES = 1024 * 1024
const MAX_MANIFEST_BYTES = 64 * 1024
const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024
const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000
const PROXY_CACHE_TTL_MS = 60_000

const INSTALL_ITEMS = [
  'plugin.json',
  'package.json',
  'LICENSE',
  'LICENSING.md',
  'THIRD-PARTY-NOTICES.md',
  'README.md',
  'README.zh.md',
  'assets',
  'skills',
  'src/shared',
  'sidecars/wallpaper_engine',
  'third_party'
]

const REQUIRED_STAGE_FILES = [
  'plugin.json',
  'sidecars/wallpaper_engine/server.mjs',
  'sidecars/wallpaper_engine/dist/runtime.js',
  'sidecars/wallpaper_engine/dist/panel.js',
  'sidecars/wallpaper_engine/dist/panel.css'
]

const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

export function parseSemver(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const match = SEMVER_RE.exec(trimmed)
  if (!match) return null
  if (match[4]?.split('.').some(id => /^0\d+$/.test(id))) return null
  return {
    raw: trimmed,
    version: `${match[1]}.${match[2]}.${match[3]}${match[4] ? `-${match[4]}` : ''}`,
    major: BigInt(match[1]),
    minor: BigInt(match[2]),
    patch: BigInt(match[3]),
    prerelease: match[4] ? match[4].split('.') : []
  }
}

export function compareVersions(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return null
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] > pb[key]) return 1
    if (pa[key] < pb[key]) return -1
  }
  const al = pa.prerelease
  const bl = pb.prerelease
  if (!al.length && !bl.length) return 0
  if (!al.length) return 1
  if (!bl.length) return -1
  const len = Math.max(al.length, bl.length)
  for (let i = 0; i < len; i++) {
    if (al[i] === undefined) return -1
    if (bl[i] === undefined) return 1
    if (al[i] === bl[i]) continue
    const aNum = /^\d+$/.test(al[i])
    const bNum = /^\d+$/.test(bl[i])
    if (aNum && bNum) {
      const av = BigInt(al[i])
      const bv = BigInt(bl[i])
      return av > bv ? 1 : -1
    }
    if (aNum !== bNum) return aNum ? -1 : 1
    return al[i] > bl[i] ? 1 : -1
  }
  return 0
}

export function isAllowedGithubUrl(rawUrl, repo = DEFAULT_REPO) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password) return false
  const owner = String(repo?.owner || DEFAULT_REPO.owner).toLowerCase()
  const name = String(repo?.repo || DEFAULT_REPO.repo).toLowerCase()
  const host = parsed.hostname.toLowerCase()
  const path = parsed.pathname.toLowerCase()

  if (host === 'api.github.com') {
    return path.startsWith(`/repos/${owner}/${name}/releases`)
  }
  if (host === 'github.com' || host === 'codeload.github.com' || host === 'raw.githubusercontent.com') {
    return path.startsWith(`/${owner}/${name}/`)
  }
  if (host.endsWith('.githubusercontent.com') && host.length > '.githubusercontent.com'.length) {
    return true
  }
  return false
}

function shouldBypassProxy(rawUrl, noProxyRaw) {
  if (!noProxyRaw) return false
  let hostname = ''
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase()
  } catch {
    return true
  }
  if (!hostname) return true
  const entries = String(noProxyRaw).split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  for (const entry of entries) {
    if (entry === '*') return true
    const clean = entry.replace(/:\d+$/, '').replace(/^\./, '')
    if (!clean) continue
    if (hostname === clean || hostname.endsWith(`.${clean}`)) return true
  }
  return false
}

function normalizeProxyCandidate(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  let candidate = s
  if (s.includes('=')) {
    const parts = s.split(';').map(p => p.trim()).filter(Boolean)
    const httpsPart = parts.find(p => /^https=/i.test(p))
    const httpPart = parts.find(p => /^http=/i.test(p))
    candidate = (httpsPart || httpPart || '').replace(/^https?=/i, '').trim()
  }
  if (!candidate) return ''
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `http://${candidate}`
  try {
    const u = new URL(candidate)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''
    return u.toString()
  } catch {
    return ''
  }
}

let winProxyCache = { at: 0, url: '', bypass: '' }

async function readWindowsProxy(env) {
  if (process.platform !== 'win32') return { url: '', bypass: '' }
  const now = Date.now()
  if (now - winProxyCache.at < PROXY_CACHE_TTL_MS) return winProxyCache
  try {
    const { stdout } = await execFileAsync('reg.exe', [
      'query',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'
    ], { windowsHide: true, timeout: 1000, env })
    const enableMatch = stdout.match(/^\s*ProxyEnable\s+REG_DWORD\s+0x([0-9a-f]+)/im)
    const enabled = enableMatch ? parseInt(enableMatch[1], 16) === 1 : false
    const serverMatch = stdout.match(/^\s*ProxyServer\s+REG_SZ\s+(.+)$/im)
    const overrideMatch = stdout.match(/^\s*ProxyOverride\s+REG_SZ\s+(.+)$/im)
    const url = enabled && serverMatch ? normalizeProxyCandidate(serverMatch[1]) : ''
    const bypass = overrideMatch ? overrideMatch[1].trim().replace(/;/g, ',').replace(/<local>/gi, 'localhost,127.0.0.1,::1') : ''
    winProxyCache = { at: now, url, bypass }
  } catch {
    winProxyCache = { at: now, url: '', bypass: '' }
  }
  return winProxyCache
}

function requestViaHttpProxy(targetUrl, proxyUrl, options = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(targetUrl)
    const proxy = new URL(proxyUrl)
    const targetPort = Number(target.port) || (target.protocol === 'https:' ? 443 : 80)
    const proxyPort = Number(proxy.port) || (proxy.protocol === 'https:' ? 443 : 80)
    const timeoutMs = Number(options.timeoutMs) || CHECK_TIMEOUT_MS
    const signal = options.signal

    if (signal?.aborted) {
      reject(signal.reason || new Error('Aborted'))
      return
    }

    let settled = false
    let connectReq = null
    let httpsReq = null
    let tlsSocket = null

    const cleanup = () => {
      signal?.removeEventListener?.('abort', onAbort)
    }
    const fail = err => {
      if (settled) return
      settled = true
      cleanup()
      try { connectReq?.destroy() } catch {}
      try { httpsReq?.destroy() } catch {}
      try { tlsSocket?.destroy() } catch {}
      reject(err)
    }
    const onAbort = () => fail(signal.reason || new Error('Aborted'))
    signal?.addEventListener?.('abort', onAbort, { once: true })

    const authHeader = proxy.username
      ? `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}`
      : ''
    const connectHeaders = { Host: `${target.hostname}:${targetPort}` }
    if (authHeader) connectHeaders['Proxy-Authorization'] = authHeader

    const transport = proxy.protocol === 'https:' ? https : http
    connectReq = transport.request({
      host: proxy.hostname,
      port: proxyPort,
      method: 'CONNECT',
      path: `${target.hostname}:${targetPort}`,
      headers: connectHeaders,
      timeout: Math.min(timeoutMs, 10_000)
    })

    connectReq.on('timeout', () => fail(new Error('Proxy CONNECT timeout')))
    connectReq.on('error', fail)
    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy()
        fail(new Error(`Proxy CONNECT HTTP ${res.statusCode}`))
        return
      }
      tlsSocket = tls.connect({ socket, servername: target.hostname })
      tlsSocket.on('error', fail)

      httpsReq = https.request({
        hostname: target.hostname,
        port: targetPort,
        path: `${target.pathname}${target.search}`,
        method: options.method || 'GET',
        headers: options.headers || {},
        createConnection: () => tlsSocket,
        timeout: timeoutMs
      }, response => {
        const chunks = []
        response.on('data', chunk => chunks.push(Buffer.from(chunk)))
        response.on('error', fail)
        response.on('end', () => {
          if (settled) return
          settled = true
          cleanup()
          const buf = Buffer.concat(chunks)
          const status = response.statusCode || 0
          const headers = new Headers()
          for (const [k, v] of Object.entries(response.headers)) {
            if (Array.isArray(v)) headers.set(k, v.join(', '))
            else if (v !== undefined) headers.set(k, String(v))
          }
          resolve({
            ok: status >= 200 && status < 300,
            status,
            url: targetUrl,
            headers,
            text: async () => buf.toString('utf8'),
            arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
          })
        })
      })
      httpsReq.on('timeout', () => fail(new Error('Proxy request timeout')))
      httpsReq.on('error', fail)
      httpsReq.end()
    })
    connectReq.end()
  })
}

export function createProxyAwareFetcher({ env = process.env, fallback = fetch } = {}) {
  return async (url, options = {}) => {
    const envProxy = normalizeProxyCandidate(
      env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || ''
    )
    let proxyUrl = envProxy
    let noProxy = env.NO_PROXY || env.no_proxy || ''
    if (!proxyUrl && process.platform === 'win32') {
      const win = await readWindowsProxy(env)
      proxyUrl = win.url
      noProxy = noProxy || win.bypass
    }
    if (proxyUrl && /^https:/i.test(String(url)) && !shouldBypassProxy(url, noProxy)) {
      try {
        return await requestViaHttpProxy(url, proxyUrl, options)
      } catch (err) {
        if (options.signal?.aborted) throw err
      }
    }
    return await fallback(url, options)
  }
}

function headerGet(headers, name) {
  if (!headers) return ''
  if (typeof headers.get === 'function') return headers.get(name) || ''
  const target = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return Array.isArray(v) ? String(v[0] || '') : String(v || '')
  }
  return ''
}

async function readLimitedText(res, maxBytes) {
  const lenRaw = headerGet(res.headers, 'content-length').trim()
  if (lenRaw) {
    const len = Number(lenRaw)
    if (!Number.isFinite(len) || len < 0 || len > maxBytes) {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      return null
    }
  }
  const text = await res.text()
  return Buffer.byteLength(text, 'utf8') <= maxBytes ? text : null
}

async function checkBranchManifest({ repo, currentVersion, doFetch, headers, timeoutMs }) {
  const owner = encodeURIComponent(repo.owner)
  const name = encodeURIComponent(repo.repo)
  const manifestUrl = `https://raw.githubusercontent.com/${owner}/${name}/main/plugin.json`
  const res = await doFetch(manifestUrl, {
    headers: { Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(timeoutMs),
    timeoutMs,
    redirect: 'error'
  })
  if (res.status === 403 || res.status === 429) {
    return { status: 'rate-limited' }
  }
  if (!res.ok) return { status: 'error', httpStatus: res.status }
  const text = await readLimitedText(res, MAX_MANIFEST_BYTES)
  if (!text) return { status: 'error' }
  let manifest
  try {
    manifest = JSON.parse(text)
  } catch {
    return { status: 'error' }
  }
  if (manifest?.name !== 'agy-skins' || !parseSemver(manifest?.version)) {
    return { status: 'error' }
  }
  const cleanVer = parseSemver(manifest.version).version
  const cmp = compareVersions(cleanVer, currentVersion)
  const downloadUrl = `https://github.com/${owner}/${name}/archive/refs/heads/main.zip`
  const releaseUrl = `https://github.com/${owner}/${name}/commits/main`
  return {
    status: cmp > 0 ? 'available' : 'current',
    source: 'branch',
    currentVersion,
    version: cleanVer,
    tag: 'main',
    releaseUrl,
    downloadUrl,
    notes: '',
    publishedAt: '',
    canInstall: cmp > 0 && isAllowedGithubUrl(downloadUrl, repo)
  }
}

async function checkWebLatestRelease({ repo, currentVersion, doFetch, headers, timeoutMs }) {
  const owner = encodeURIComponent(repo.owner)
  const name = encodeURIComponent(repo.repo)
  const latestUrl = `https://github.com/${owner}/${name}/releases/latest`
  const res = await doFetch(latestUrl, {
    method: 'HEAD',
    headers,
    signal: AbortSignal.timeout(timeoutMs),
    timeoutMs,
    redirect: 'manual'
  })
  await Promise.resolve(res.body?.cancel?.()).catch(() => {})
  if (res.status === 404) return { status: 'no-release' }
  if (res.status === 403 || res.status === 429) return { status: 'rate-limited' }
  const rawLoc = [301, 302, 303, 307, 308].includes(res.status)
    ? headerGet(res.headers, 'location')
    : (res.status === 200 && res.url && res.url !== latestUrl ? res.url : '')
  if (!rawLoc) return { status: 'error' }
  let target
  try {
    target = new URL(rawLoc, latestUrl)
  } catch {
    return { status: 'error' }
  }
  if (!isAllowedGithubUrl(target.toString(), repo)) return { status: 'error' }
  const cleanPath = target.pathname.replace(/\/+$/, '')
  if (cleanPath.toLowerCase() === `/${repo.owner}/${repo.repo}/releases`.toLowerCase()) {
    return { status: 'no-release' }
  }
  const tagMatch = cleanPath.match(/^\/([^/]+)\/([^/]+)\/releases\/tag\/([^/]+)$/)
  if (!tagMatch) return { status: 'error' }
  let tag = ''
  try { tag = decodeURIComponent(tagMatch[3]) } catch { return { status: 'error' } }
  const parsed = parseSemver(tag)
  if (!parsed || parsed.prerelease.length) return { status: 'error' }
  const cmp = compareVersions(parsed.version, currentVersion)
  const downloadUrl = `https://github.com/${owner}/${name}/archive/refs/tags/${encodeURIComponent(tag)}.zip`
  return {
    status: cmp > 0 ? 'available' : 'current',
    source: 'release',
    currentVersion,
    version: parsed.version,
    tag,
    releaseUrl: target.toString(),
    downloadUrl,
    notes: '',
    publishedAt: '',
    canInstall: cmp > 0 && isAllowedGithubUrl(downloadUrl, repo)
  }
}

export async function checkForUpdates({
  currentVersion,
  repo = DEFAULT_REPO,
  fetcher,
  env = process.env,
  timeoutMs = CHECK_TIMEOUT_MS
} = {}) {
  const cleanCurrent = parseSemver(String(currentVersion || ''))?.version || String(currentVersion || '')
  const doFetch = fetcher || createProxyAwareFetcher({ env })
  const owner = encodeURIComponent(repo.owner)
  const name = encodeURIComponent(repo.repo)
  const headers = { 'User-Agent': `agy-skins/${cleanCurrent}` }
  const apiUrl = `https://api.github.com/repos/${owner}/${name}/releases/latest`

  let releaseCandidate = null
  let rateLimited = false
  let tryBranch = false

  try {
    const res = await doFetch(apiUrl, {
      headers: { Accept: 'application/vnd.github+json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      timeoutMs,
      redirect: 'error'
    })
    if (res.status === 403 || res.status === 429) {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      const webRes = await checkWebLatestRelease({ repo, currentVersion: cleanCurrent, doFetch, headers, timeoutMs }).catch(() => ({ status: 'error' }))
      if (webRes.status === 'available') return webRes
      if (webRes.status === 'rate-limited' || webRes.status === 'error') rateLimited = true
      if (webRes.status === 'current') releaseCandidate = webRes
      if (webRes.status === 'no-release' || webRes.status === 'current') tryBranch = true
    } else if (res.status === 404) {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      tryBranch = true
    } else if (res.ok) {
      const text = await readLimitedText(res, MAX_JSON_BYTES)
      const data = text ? JSON.parse(text) : null
      const tag = typeof data?.tag_name === 'string' ? data.tag_name.trim() : ''
      const parsed = parseSemver(tag)
      if (!data?.draft && !data?.prerelease && parsed && !parsed.prerelease.length) {
        const cmp = compareVersions(parsed.version, cleanCurrent)
        const downloadUrl = `https://github.com/${owner}/${name}/archive/refs/tags/${encodeURIComponent(tag)}.zip`
        const releaseUrl = typeof data.html_url === 'string' && isAllowedGithubUrl(data.html_url, repo)
          ? data.html_url
          : `https://github.com/${owner}/${name}/releases/tag/${encodeURIComponent(tag)}`
        const result = {
          status: cmp > 0 ? 'available' : 'current',
          source: 'release',
          currentVersion: cleanCurrent,
          version: parsed.version,
          tag,
          releaseUrl,
          downloadUrl,
          notes: typeof data.body === 'string' ? data.body.slice(0, 12_000) : '',
          publishedAt: typeof data.published_at === 'string' ? data.published_at : '',
          canInstall: cmp > 0 && isAllowedGithubUrl(downloadUrl, repo)
        }
        if (result.status === 'available') return result
        releaseCandidate = result
        tryBranch = true
      } else {
        tryBranch = true
      }
    } else {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      tryBranch = true
    }
  } catch {
    tryBranch = true
  }

  if (tryBranch) {
    try {
      const branchRes = await checkBranchManifest({ repo, currentVersion: cleanCurrent, doFetch, headers, timeoutMs })
      if (branchRes.status === 'available') {
        if (!releaseCandidate || compareVersions(branchRes.version, releaseCandidate.version) > 0) {
          return branchRes
        }
      }
      if (branchRes.status === 'rate-limited' && !releaseCandidate) {
        rateLimited = true
      } else if (branchRes.status === 'current' && !releaseCandidate) {
        return branchRes
      }
    } catch {}
  }

  if (releaseCandidate) return releaseCandidate
  if (rateLimited) {
    return {
      status: 'rate-limited',
      source: '',
      currentVersion: cleanCurrent,
      version: '',
      tag: '',
      releaseUrl: `https://github.com/${owner}/${name}/releases`,
      downloadUrl: '',
      notes: '',
      publishedAt: '',
      canInstall: false
    }
  }
  return {
    status: 'error',
    source: '',
    currentVersion: cleanCurrent,
    version: '',
    tag: '',
    releaseUrl: `https://github.com/${owner}/${name}/releases`,
    downloadUrl: '',
    notes: '',
    publishedAt: '',
    canInstall: false
  }
}

export async function extractZipArchive(zipPath, destDir) {
  mkdirSync(destDir, { recursive: true })
  if (process.platform === 'win32') {
    try {
      await execFileAsync('tar.exe', ['-xf', zipPath, '-C', destDir], { windowsHide: true, timeout: 60_000 })
      return
    } catch {
      const esc = s => String(s).replace(/'/g, "''")
      await execFileAsync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `Expand-Archive -LiteralPath '${esc(zipPath)}' -DestinationPath '${esc(destDir)}' -Force`
      ], { windowsHide: true, timeout: 60_000 })
      return
    }
  }
  try {
    await execFileAsync('unzip', ['-q', zipPath, '-d', destDir], { timeout: 60_000 })
  } catch {
    await execFileAsync('tar', ['-xf', zipPath, '-C', destDir], { timeout: 60_000 })
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!existsSync(filePath)) return fallback
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJsonAtomic(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8')
  renameSync(tmp, filePath)
}

function assertNoSymlinks(targetPath) {
  const st = lstatSync(targetPath)
  if (st.isSymbolicLink()) {
    throw new Error(`Refusing symbolic link in update package: ${targetPath}`)
  }
  if (st.isDirectory()) {
    for (const entry of readdirSync(targetPath, { withFileTypes: true })) {
      assertNoSymlinks(join(targetPath, entry.name))
    }
  }
}

function findExtractedRoot(extractDir) {
  if (existsSync(join(extractDir, 'plugin.json'))) return extractDir
  const dirs = readdirSync(extractDir, { withFileTypes: true }).filter(d => d.isDirectory())
  for (const d of dirs) {
    const candidate = join(extractDir, d.name)
    if (existsSync(join(candidate, 'plugin.json'))) return candidate
  }
  return ''
}

async function downloadArchiveBytes({ url, currentVersion, repo, doFetch }) {
  let currentUrl = url
  for (let hop = 0; hop <= 5; hop++) {
    if (!isAllowedGithubUrl(currentUrl, repo)) {
      throw new Error('Blocked update download URL outside GitHub allowlist')
    }
    const res = await doFetch(currentUrl, {
      headers: { 'User-Agent': `agy-skins/${currentVersion}` },
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      redirect: 'manual'
    })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = headerGet(res.headers, 'location')
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      if (!loc) throw new Error('Update redirect missing Location header')
      currentUrl = new URL(loc, currentUrl).toString()
      continue
    }
    if (!res.ok) {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      throw new Error(`Update download failed (HTTP ${res.status})`)
    }
    if (res.url && !isAllowedGithubUrl(res.url, repo)) {
      await Promise.resolve(res.body?.cancel?.()).catch(() => {})
      throw new Error('Blocked redirected update download origin')
    }
    const lenRaw = headerGet(res.headers, 'content-length').trim()
    if (lenRaw) {
      const len = Number(lenRaw)
      if (!Number.isFinite(len) || len <= 0 || len > MAX_ARCHIVE_BYTES) {
        await Promise.resolve(res.body?.cancel?.()).catch(() => {})
        throw new Error('Update archive exceeds allowed size')
      }
    }
    const buf = Buffer.from(await res.arrayBuffer())
    if (!buf.length || buf.length > MAX_ARCHIVE_BYTES) {
      throw new Error('Update archive is empty or exceeds size limit')
    }
    return buf
  }
  throw new Error('Too many redirects while downloading update')
}

export function createUpdateManager({
  dataDir,
  pluginRoot,
  currentVersion,
  repo = DEFAULT_REPO,
  env = process.env,
  fetcher,
  extractArchive = extractZipArchive,
  now = () => Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  onChange = null
} = {}) {
  const cleanCurrent = parseSemver(String(currentVersion || ''))?.version || String(currentVersion || '0.0.0')
  const checkFile = join(dataDir, 'update-check.json')
  const stateFile = join(dataDir, 'update-state.json')
  const doFetch = fetcher || createProxyAwareFetcher({ env })

  let installPromise = null
  let checkPromise = null

  const loadCheck = () => {
    const raw = readJsonSafe(checkFile, null)
    return raw && typeof raw === 'object' ? raw : {}
  }

  const loadInstallState = () => {
    const raw = readJsonSafe(stateFile, null)
    return raw && typeof raw === 'object' ? raw : { status: 'idle' }
  }

  const setInstallState = next => {
    const payload = {
      status: String(next?.status || 'idle'),
      version: String(next?.version || ''),
      error: String(next?.error || ''),
      at: now()
    }
    try { writeJsonAtomic(stateFile, payload) } catch {}
    onChange?.(getSnapshot())
    return payload
  }

  const isDevCheckout = () => existsSync(join(pluginRoot, '.git'))

  function getSnapshot() {
    const cached = loadCheck()
    let installState = loadInstallState()
    let status = ['available', 'current', 'rate-limited', 'error', 'idle'].includes(cached.status)
      ? cached.status
      : 'idle'
    const version = typeof cached.version === 'string' ? cached.version : ''
    let dismissedVersion = typeof cached.dismissedVersion === 'string' ? cached.dismissedVersion : ''

    if (version && compareVersions(cleanCurrent, version) >= 0) {
      if (status === 'available') status = 'current'
    }
    if (dismissedVersion && compareVersions(cleanCurrent, dismissedVersion) >= 0) {
      dismissedVersion = ''
    }
    if (installState.status === 'completed' && installState.version && compareVersions(cleanCurrent, installState.version) >= 0) {
      installState = { status: 'idle', version: '', error: '', at: installState.at || 0 }
      try { rmSync(stateFile, { force: true }) } catch {}
    }

    const activeInstall = ['preparing', 'downloading', 'verifying', 'installing'].includes(installState.status)
    if (activeInstall && !installPromise && installState.at && now() - installState.at > 5 * 60_000) {
      installState = { status: 'failed', version: installState.version || '', error: 'Previous update timed out', at: now() }
    }

    return {
      currentVersion: cleanCurrent,
      status,
      source: typeof cached.source === 'string' ? cached.source : '',
      version,
      tag: typeof cached.tag === 'string' ? cached.tag : '',
      releaseUrl: typeof cached.releaseUrl === 'string' ? cached.releaseUrl : '',
      downloadUrl: typeof cached.downloadUrl === 'string' ? cached.downloadUrl : '',
      notes: typeof cached.notes === 'string' ? cached.notes : '',
      publishedAt: typeof cached.publishedAt === 'string' ? cached.publishedAt : '',
      canInstall: Boolean(cached.canInstall && status === 'available' && !isDevCheckout()),
      isDevCheckout: isDevCheckout(),
      dismissedVersion,
      checkedAtMs: Number.isFinite(cached.checkedAtMs) ? cached.checkedAtMs : 0,
      installState
    }
  }

  async function checkNow({ force = true } = {}) {
    if (checkPromise) return await checkPromise
    const prev = loadCheck()
    const elapsed = prev.checkedAtMs ? now() - prev.checkedAtMs : Infinity
    if (!force && prev.checkedAtMs && elapsed < ttlMs && ['available', 'current'].includes(prev.status)) {
      return getSnapshot()
    }
    checkPromise = (async () => {
      const result = await checkForUpdates({ currentVersion: cleanCurrent, repo, fetcher: doFetch, env })
      const cur = loadCheck()
      const next = {
        ...cur,
        ...result,
        checkedAtMs: ['available', 'current'].includes(result.status) ? now() : (cur.checkedAtMs || 0),
        dismissedVersion: cur.dismissedVersion || ''
      }
      if (result.status === 'rate-limited' && cur.status === 'available' && cur.version && compareVersions(cur.version, cleanCurrent) > 0) {
        next.status = 'available'
        next.version = cur.version
        next.tag = cur.tag || ''
        next.releaseUrl = cur.releaseUrl || next.releaseUrl
        next.downloadUrl = cur.downloadUrl || ''
        next.notes = cur.notes || ''
        next.canInstall = Boolean(cur.canInstall)
      }
      try { writeJsonAtomic(checkFile, next) } catch {}
      const snap = getSnapshot()
      onChange?.(snap)
      return snap
    })().finally(() => {
      checkPromise = null
    })
    return await checkPromise
  }

  function dismiss(version) {
    const clean = parseSemver(String(version || ''))?.version || ''
    const cur = loadCheck()
    const next = { ...cur, dismissedVersion: clean }
    try { writeJsonAtomic(checkFile, next) } catch {}
    const snap = getSnapshot()
    onChange?.(snap)
    return snap
  }

  async function runInstallJob({ targetVersion, downloadUrl }) {
    const workDir = mkdtempSync(join(tmpdir(), 'agy-skins-update-'))
    const zipPath = join(workDir, 'update.zip')
    const extractDir = join(workDir, 'extracted')
    const stageDir = join(workDir, 'stage')
    const lockFile = join(pluginRoot, '.update-in-progress')

    try {
      setInstallState({ status: 'downloading', version: targetVersion, error: '' })
      const bytes = await downloadArchiveBytes({ url: downloadUrl, currentVersion: cleanCurrent, repo, doFetch })
      writeFileSync(zipPath, bytes)

      setInstallState({ status: 'verifying', version: targetVersion, error: '' })
      await extractArchive(zipPath, extractDir)

      const extractedRoot = findExtractedRoot(extractDir)
      if (!extractedRoot) {
        throw new Error('Update archive missing plugin.json')
      }
      const manifest = JSON.parse(readFileSync(join(extractedRoot, 'plugin.json'), 'utf8'))
      if (manifest?.name !== 'agy-skins' || !parseSemver(manifest?.version)) {
        throw new Error('Update archive contains invalid plugin.json')
      }
      const pkgVersion = parseSemver(manifest.version).version
      if (compareVersions(pkgVersion, cleanCurrent) <= 0) {
        throw new Error(`Update version ${pkgVersion} is not newer than ${cleanCurrent}`)
      }
      if (targetVersion && pkgVersion !== targetVersion) {
        throw new Error(`Expected v${targetVersion} but downloaded v${pkgVersion}`)
      }

      for (const reqRel of REQUIRED_STAGE_FILES) {
        const reqPath = join(extractedRoot, reqRel)
        if (!existsSync(reqPath) || statSync(reqPath).size === 0) {
          throw new Error(`Update archive missing required build file: ${reqRel}`)
        }
      }

      mkdirSync(stageDir, { recursive: true })
      for (const rel of INSTALL_ITEMS) {
        const src = join(extractedRoot, rel)
        if (!existsSync(src)) continue
        assertNoSymlinks(src)
        const dst = join(stageDir, rel)
        mkdirSync(dirname(dst), { recursive: true })
        cpSync(src, dst, { recursive: true })
      }

      setInstallState({ status: 'installing', version: pkgVersion, error: '' })
      mkdirSync(pluginRoot, { recursive: true })
      writeFileSync(lockFile, String(now()))
      cpSync(stageDir, pluginRoot, { recursive: true, force: true })

      for (const reqRel of ['plugin.json', 'sidecars/wallpaper_engine/dist/runtime.js']) {
        const installedPath = join(pluginRoot, reqRel)
        if (!existsSync(installedPath) || statSync(installedPath).size === 0) {
          throw new Error(`Installed target verification failed for ${reqRel}`)
        }
      }

      setInstallState({ status: 'completed', version: pkgVersion, error: '' })
    } catch (err) {
      setInstallState({ status: 'failed', version: targetVersion, error: String(err?.message || err).slice(0, 240) })
    } finally {
      try { rmSync(lockFile, { force: true }) } catch {}
      try { rmSync(workDir, { recursive: true, force: true }) } catch {}
      installPromise = null
    }
  }

  async function startInstall({ expectedVersion = '' } = {}) {
    if (isDevCheckout()) {
      throw new Error('Cannot hot-overwrite a .git development checkout; run git pull or update.bat/update.sh instead')
    }
    const curInstall = loadInstallState()
    if (installPromise || ['preparing', 'downloading', 'verifying', 'installing'].includes(curInstall.status)) {
      if (!curInstall.at || now() - curInstall.at < 5 * 60_000) {
        throw new Error('An update installation is already in progress')
      }
    }

    let snap = getSnapshot()
    if (snap.status !== 'available' || !snap.downloadUrl) {
      snap = await checkNow({ force: true })
    }
    if (snap.status !== 'available' || !snap.downloadUrl) {
      throw new Error('No installable update is currently available')
    }
    if (expectedVersion && snap.version !== expectedVersion) {
      throw new Error(`Available version changed to v${snap.version}; please retry`)
    }
    if (!isAllowedGithubUrl(snap.downloadUrl, repo)) {
      throw new Error('Blocked disallowed update download URL')
    }

    setInstallState({ status: 'preparing', version: snap.version, error: '' })
    installPromise = runInstallJob({ targetVersion: snap.version, downloadUrl: snap.downloadUrl })
    return { started: true, update: getSnapshot(), done: installPromise }
  }

  return {
    getSnapshot,
    checkNow,
    dismiss,
    startInstall
  }
}
