import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { HostEntries, createHostEntries } from '../src/engine/host-entries.js'
import { SETTINGS_SIDEBAR_LABEL } from '../src/shared/i18n.js'

const ROOT = resolve(import.meta.dirname, '..')

class MockNode {
  constructor(tagName = 'DIV', isSvg = false) {
    this.nodeType = 1
    this.tagName = tagName.toUpperCase()
    this.isSvg = isSvg
    this.children = []
    this.parentElement = null
    this.id = ''
    this.attrs = new Map()
    this.dataset = new Proxy({}, {
      get: (_, prop) => {
        if (typeof prop !== 'string') return undefined
        const attr = 'data-' + prop.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
        return this.attrs.get(attr)
      },
      set: (_, prop, val) => {
        if (typeof prop !== 'string') return true
        const attr = 'data-' + prop.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
        this.attrs.set(attr, String(val))
        return true
      },
      deleteProperty: (_, prop) => {
        if (typeof prop !== 'string') return true
        const attr = 'data-' + prop.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
        this.attrs.delete(attr)
        return true
      }
    })
    this.listeners = new Map()
    this.style = {
      setProperty: (k, v) => { this.style[k] = v },
      removeProperty: k => { delete this.style[k] }
    }
    this._textContent = ''
    this._innerHTML = ''
    if (isSvg) {
      Object.defineProperty(this, 'className', {
        get: () => ({ baseVal: this.attrs.get('class') || '' }),
        set: () => { throw new TypeError('Cannot assign to read only property className of SVGElement') }
      })
    } else {
      this._className = ''
      Object.defineProperty(this, 'className', {
        get: () => this._className,
        set: v => {
          this._className = String(v)
          this.attrs.set('class', this._className)
        }
      })
    }
    this.classList = {
      contains: cls => (this.attrs.get('class') || '').split(/\s+/).includes(cls),
      add: (...list) => {
        const set = new Set((this.attrs.get('class') || '').split(/\s+/).filter(Boolean))
        for (const c of list) set.add(c)
        const next = [...set].join(' ')
        this.attrs.set('class', next)
        if (!this.isSvg) this._className = next
      },
      remove: (...list) => {
        const set = new Set((this.attrs.get('class') || '').split(/\s+/).filter(Boolean))
        for (const c of list) set.delete(c)
        const next = [...set].join(' ')
        this.attrs.set('class', next)
        if (!this.isSvg) this._className = next
      },
      toggle: (cls, force) => {
        const has = this.classList.contains(cls)
        const want = force === undefined ? !has : Boolean(force)
        if (want) this.classList.add(cls)
        else this.classList.remove(cls)
        return want
      }
    }
  }

  get isConnected() {
    let cur = this
    while (cur.parentElement) cur = cur.parentElement
    return cur.tagName === 'HTML' || cur.tagName === 'BODY' || cur.tagName === 'HEAD'
  }

  get firstElementChild() {
    return this.children.find(c => c.nodeType === 1) || null
  }

  get nextElementSibling() {
    if (!this.parentElement) return null
    const idx = this.parentElement.children.indexOf(this)
    return this.parentElement.children.slice(idx + 1).find(c => c.nodeType === 1) || null
  }

  set textContent(val) {
    this._textContent = String(val)
  }

  get textContent() {
    return this._textContent || this.children.map(c => c.textContent).join('')
  }

  set innerHTML(val) {
    this._innerHTML = String(val)
    if (val === '') this.children = []
  }

  get innerHTML() {
    return this._innerHTML
  }

  appendChild(child) {
    if (child.parentElement) child.remove()
    child.parentElement = this
    this.children.push(child)
    return child
  }

  insertBefore(newNode, refNode) {
    if (!refNode) return this.appendChild(newNode)
    if (newNode.parentElement) newNode.remove()
    newNode.parentElement = this
    const idx = this.children.indexOf(refNode)
    if (idx === -1) this.children.push(newNode)
    else this.children.splice(idx, 0, newNode)
    return newNode
  }

  insertAdjacentElement(pos, node) {
    if (pos === 'afterend' && this.parentElement) {
      if (node.parentElement) node.remove()
      node.parentElement = this.parentElement
      const idx = this.parentElement.children.indexOf(this)
      this.parentElement.children.splice(idx + 1, 0, node)
    }
    return node
  }

  replaceChildren(...nodes) {
    this.children = []
    for (const n of nodes.flat()) {
      if (n) this.appendChild(n)
    }
  }

  remove() {
    if (!this.parentElement) return
    const idx = this.parentElement.children.indexOf(this)
    if (idx !== -1) this.parentElement.children.splice(idx, 1)
    this.parentElement = null
  }

  setAttribute(k, v) {
    const val = String(v)
    this.attrs.set(k, val)
    if (k === 'id') this.id = val
    if (k === 'class' && !this.isSvg) this._className = val
  }

  getAttribute(k) {
    if (k === 'id' && this.id) return this.id
    return this.attrs.get(k) ?? null
  }

  removeAttribute(k) {
    this.attrs.delete(k)
  }

  addEventListener(type, fn, opts) {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture)
    if (!this.listeners.has(type)) this.listeners.set(type, [])
    this.listeners.get(type).push({ fn, capture })
  }

  removeEventListener(type, fn, opts) {
    const capture = typeof opts === 'boolean' ? opts : Boolean(opts?.capture)
    const list = this.listeners.get(type)
    if (!list) return
    this.listeners.set(type, list.filter(e => !(e.fn === fn && e.capture === capture)))
  }

  dispatchEvent(ev) {
    ev.target = ev.target || this
    ev.currentTarget = this
    for (const entry of [...(this.listeners.get(ev.type) || [])]) entry.fn(ev)
  }

  contains(other) {
    let cur = other
    while (cur) {
      if (cur === this) return true
      cur = cur.parentElement
    }
    return false
  }

  matches(sel) {
    return sel.split(',').map(s => s.trim()).some(part => {
      if (!part) return false
      if (part === 'svg') return this.tagName === 'SVG'
      if (part === 'span') return this.tagName === 'SPAN'
      if (part === 'button') return this.tagName === 'BUTTON'
      if (part.startsWith('#')) return this.id === part.slice(1)
      if (part.startsWith('.')) {
        const cls = part.slice(1).replace(/\\\//g, '/')
        return (this.attrs.get('class') || '').split(/\s+/).includes(cls)
      }
      const attrMatch = part.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/)
      if (attrMatch) {
        const [, name, expected] = attrMatch
        if (!this.attrs.has(name)) return false
        return expected === undefined ? true : this.attrs.get(name) === expected
      }
      return this.tagName === part.toUpperCase()
    })
  }

  closest(sel) {
    let cur = this
    while (cur) {
      if (cur.matches?.(sel)) return cur
      cur = cur.parentElement
    }
    return null
  }

  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null
  }

  querySelectorAll(sel) {
    const out = []
    const walk = node => {
      for (const ch of node.children) {
        if (ch.nodeType === 1) {
          if (ch.matches?.(sel)) out.push(ch)
          walk(ch)
        }
      }
    }
    walk(this)
    return out
  }
}

function setupHostDom({ htmlLang = 'zh-CN' } = {}) {
  const prevWin = globalThis.window
  const prevDoc = globalThis.document
  const prevMo = globalThis.MutationObserver
  const prevRaf = globalThis.requestAnimationFrame
  const prevCaf = globalThis.cancelAnimationFrame
  const prevFetch = globalThis.fetch
  const prevNode = globalThis.Node
  const prevChrome = globalThis.chrome

  const observers = []
  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb
      this.target = null
      this.opts = null
      observers.push(this)
    }
    observe(target, opts) {
      this.target = target
      this.opts = opts
    }
    disconnect() {
      this.target = null
    }
  }

  const html = new MockNode('HTML')
  html.lang = htmlLang
  const head = new MockNode('HEAD')
  const body = new MockNode('BODY')
  html.appendChild(head)
  html.appendChild(body)

  const modal = new MockNode('DIV')
  modal.className = 'settings-modal-container'
  const sidebar = new MockNode('DIV')
  sidebar.setAttribute('data-testid', 'settings-sidebar')

  const appearanceWrap = new MockNode('DIV')
  appearanceWrap.className = 'relative group/nav-item mx-2'
  const appearanceBtn = new MockNode('BUTTON')
  appearanceBtn.setAttribute('data-testid', 'settings-nav-item-Appearance')
  appearanceBtn.className = 'flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none bg-sidebar-secondary'
  const appearanceIcon = new MockNode('SVG', true)
  const appearanceSpan = new MockNode('SPAN')
  appearanceSpan.textContent = '外观'
  appearanceBtn.appendChild(appearanceIcon)
  appearanceBtn.appendChild(appearanceSpan)
  appearanceWrap.appendChild(appearanceBtn)
  sidebar.appendChild(appearanceWrap)

  const scroller = new MockNode('DIV')
  scroller.className = 'overflow-auto'
  const nativeContent = new MockNode('DIV')
  scroller.appendChild(nativeContent)

  modal.appendChild(sidebar)
  modal.appendChild(scroller)
  body.appendChild(modal)

  const doc = {
    documentElement: html,
    head,
    body,
    createElement: tag => new MockNode(tag, false),
    createElementNS: (_ns, tag) => new MockNode(tag, true),
    createTextNode: txt => {
      const n = new MockNode('#TEXT')
      n.nodeType = 3
      n._textContent = String(txt)
      return n
    },
    getElementById: id => html.querySelector(`#${id}`),
    querySelector: sel => html.querySelector(sel),
    querySelectorAll: sel => html.querySelectorAll(sel),
    addEventListener: () => {},
    removeEventListener: () => {}
  }

  const win = {
    addEventListener: () => {},
    removeEventListener: () => {}
  }

  globalThis.Node = MockNode
  globalThis.document = doc
  globalThis.window = win
  globalThis.MutationObserver = MockMutationObserver
  globalThis.requestAnimationFrame = cb => { cb(); return 1 }
  globalThis.cancelAnimationFrame = () => {}
  globalThis.fetch = async () => ({ ok: false, status: 500 })
  delete globalThis.chrome

  return {
    html,
    head,
    body,
    sidebar,
    scroller,
    nativeContent,
    appearanceBtn,
    observers,
    triggerLangChange(nextLang) {
      html.lang = nextLang
      for (const obs of observers) {
        if (obs.target === html && obs.opts?.attributeFilter?.includes('lang')) {
          obs.cb([{ type: 'attributes', attributeName: 'lang', target: html }])
        }
      }
    },
    restore() {
      globalThis.window = prevWin
      globalThis.document = prevDoc
      globalThis.MutationObserver = prevMo
      globalThis.requestAnimationFrame = prevRaf
      globalThis.cancelAnimationFrame = prevCaf
      globalThis.fetch = prevFetch
      globalThis.Node = prevNode
      if (prevChrome !== undefined) globalThis.chrome = prevChrome
      else delete globalThis.chrome
    }
  }
}

test('plugin.json registers Wallpaper v2.3.0 manifest', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'plugin.json'), 'utf8'))
  assert.equal(manifest.displayName, 'Wallpaper')
  assert.equal(manifest.version, '2.3.0')
  assert.equal(SETTINGS_SIDEBAR_LABEL, 'Wallpaper')
})

test('HostEntries avoids iframes and svg.className assignments', () => {
  const entry = new HostEntries()
  assert.equal(typeof entry.start, 'function')
  assert.equal(typeof entry.update, 'function')
  assert.equal(typeof entry.destroy, 'function')

  const created = createHostEntries()
  assert.equal(typeof created.start, 'function')

  const rawSrc = readFileSync(join(ROOT, 'src', 'engine', 'host-entries.js'), 'utf8')
  const codeOnly = rawSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  assert.equal(/<iframe/i.test(codeOnly), false, 'Settings & modal must not embed iframes')
  assert.equal(/createElement\s*\(\s*['"]iframe['"]\s*\)/i.test(codeOnly), false)
  assert.equal(/\bsvg\.className\s*=/.test(codeOnly), false, 'Must use setAttribute for SVG class')
  assert.match(codeOnly, /createTranslator/)
  assert.match(codeOnly, /detectHostUiLocale/)
})

test('HostEntries injects 16x16 icon, syncs active/inactive classes, mutes native SVG icons, and follows language changes live', () => {
  const dom = setupHostDom({ htmlLang: 'zh-CN' })
  const entry = createHostEntries()
  try {
    entry.start()

    const wrap = dom.head.parentElement.querySelector('#agy-skins-settings-nav-wrap')
    assert.ok(wrap, 'Nav wrapper should be inserted')
    assert.equal(wrap.className, 'relative group/nav-item mx-2')
    assert.equal(dom.sidebar.children[1], wrap, 'Nav wrapper should follow Appearance item')

    const navBtn = dom.sidebar.querySelector('#agy-skins-settings-nav')
    assert.ok(navBtn)
    assert.equal(navBtn.getAttribute('data-testid'), 'settings-nav-item-Wallpaper')

    const icon = navBtn.querySelector('[data-agy-nav-icon="true"]')
    assert.ok(icon, '16x16 SVG icon must be rendered inside nav button')
    assert.equal(icon.getAttribute('width'), '16')
    assert.equal(icon.getAttribute('height'), '16')
    assert.equal(icon.getAttribute('aria-hidden'), 'true')
    assert.equal(
      icon.getAttribute('class'),
      'shrink-0 transition-colors text-muted-foreground group-hover/nav-item:text-foreground'
    )

    const labelSpan = navBtn.querySelector('[data-agy-nav-label="true"]')
    assert.ok(labelSpan)
    assert.equal(labelSpan.textContent, '壁纸')
    assert.equal(navBtn.getAttribute('aria-current'), null)

    // Verify native nav muting CSS covers both > svg and > span
    const hostCss = dom.head.querySelector('#agy-skins-host-entries-css')?.textContent || ''
    assert.match(hostCss, /\[data-agy-native-nav-muted="true"\]\s*>\s*svg/)
    assert.match(hostCss, /\[data-agy-native-nav-muted="true"\]\s*>\s*span/)

    // Live switch Antigravity UI to English via <html lang="en"> mutation
    dom.triggerLangChange('en')
    assert.equal(labelSpan.textContent, 'Wallpaper')

    // Live switch back to Chinese
    dom.triggerLangChange('zh-CN')
    assert.equal(labelSpan.textContent, '壁纸')

    // Explicit user language override in config takes precedence over host lang
    entry.update({ config: { uiLanguage: 'en' } })
    assert.equal(labelSpan.textContent, 'Wallpaper')

    // Reverting config to auto follows host lang again
    entry.update({ config: { uiLanguage: 'auto' } })
    assert.equal(labelSpan.textContent, '壁纸')

    // Clicking navBtn activates active state (text-foreground icon + aria-current="page" + native muting)
    navBtn.dispatchEvent({ type: 'click', preventDefault() {}, stopPropagation() {} })
    assert.equal(icon.getAttribute('class'), 'shrink-0 transition-colors text-foreground')
    assert.equal(navBtn.getAttribute('aria-current'), 'page')
    assert.equal(dom.appearanceBtn.getAttribute('data-agy-native-nav-muted'), 'true')
    assert.equal(dom.nativeContent.style.display, 'none')
    assert.ok(dom.scroller.querySelector('#agy-skins-settings-pane'))

    // Clicking a native nav button deactivates Wallpaper pane cleanly
    dom.sidebar.dispatchEvent({ type: 'click', target: dom.appearanceBtn })
    assert.equal(
      icon.getAttribute('class'),
      'shrink-0 transition-colors text-muted-foreground group-hover/nav-item:text-foreground'
    )
    assert.equal(navBtn.getAttribute('aria-current'), null)
    assert.equal(dom.appearanceBtn.getAttribute('data-agy-native-nav-muted'), null)
    assert.equal(dom.nativeContent.style.display, '')
  } finally {
    entry.destroy()
    dom.restore()
  }
})

test('HostEntries renders sidebar update badge and floating Liquid Glass callout with live localization and dismiss', async () => {
  const dom = setupHostDom({ htmlLang: 'zh-CN' })
  const fetchedCalls = []
  globalThis.fetch = async (url, opts) => {
    fetchedCalls.push({ url: String(url), body: opts?.body ? JSON.parse(opts.body) : null })
    if (String(url).includes('update-dismiss')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          update: {
            currentVersion: '2.3.0',
            status: 'available',
            version: '2.4.0',
            canInstall: true,
            dismissedVersion: '2.4.0',
            installState: { status: 'idle' }
          }
        })
      }
    }
    return { ok: false, status: 500 }
  }

  const entry = createHostEntries()
  try {
    entry.update({
      runtimeOrigin: 'http://127.0.0.1:45678',
      studioToken: 'tok123',
      version: '2.3.0',
      config: { uiLanguage: 'auto', updateNotifyBanner: true },
      update: {
        currentVersion: '2.3.0',
        status: 'available',
        version: '2.4.0',
        canInstall: true,
        notes: 'Added amazing feature',
        dismissedVersion: '',
        installState: { status: 'idle' }
      }
    })

    const badge = dom.sidebar.querySelector('[data-agy-nav-badge="true"]')
    assert.ok(badge, 'Sidebar nav badge should appear when an update is available')
    assert.equal(badge.textContent, '新版')

    const callout = dom.body.querySelector('#agy-skins-update-callout')
    assert.ok(callout, 'Floating update callout should be mounted in body')
    assert.match(callout.textContent, /壁纸引擎发现新版本 v2\.4\.0/)
    assert.match(callout.textContent, /v2\.3\.0 → v2\.4\.0/)
    assert.match(callout.textContent, /Added amazing feature/)

    // Live switch to English updates both badge and callout text
    dom.triggerLangChange('en')
    assert.equal(badge.textContent, 'New')
    assert.match(callout.textContent, /Wallpaper Engine v2\.4\.0 available/)

    // Clicking Dismiss hides callout and badge and notifies backend
    const dismissBtn = callout.querySelectorAll('button').find(b => b.textContent === 'Dismiss')
    assert.ok(dismissBtn)
    dismissBtn.dispatchEvent({ type: 'click' })
    await new Promise(r => setTimeout(r, 10))

    assert.equal(dom.body.querySelector('#agy-skins-update-callout'), null)
    assert.equal(dom.sidebar.querySelector('[data-agy-nav-badge="true"]'), null)
    assert.ok(fetchedCalls.some(c => c.url.includes('/studio-api/update-dismiss') && c.body?.version === '2.4.0'))
  } finally {
    entry.destroy()
    dom.restore()
  }
})
