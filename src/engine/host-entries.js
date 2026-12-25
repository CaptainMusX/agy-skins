/**
 * Native Antigravity host integration entries (pure host DOM, zero embedded frames):
 *  1) Native-styled sidebar item with 16x16 SVG icon and reactive i18n label
 *     ("壁纸" / "Wallpaper") in [data-testid="settings-sidebar"], mounting
 *     #agy-skins-settings-pane directly inside Settings' scrollable pane.
 *  2) Global Alt+Shift+W Studio dialog (#agy-skins-studio-dialog) with unified glass.
 */
import { createTranslator, detectHostUiLocale } from '../shared/i18n.js'
import { mountWePicker, ensureWePickerStyles } from '../ui/we-picker-app.js'

const NAV_ID = 'agy-skins-settings-nav'
const NAV_WRAP_ID = 'agy-skins-settings-nav-wrap'
const PANE_ID = 'agy-skins-settings-pane'
const BACKDROP_ID = 'agy-skins-studio-backdrop'
const DIALOG_ID = 'agy-skins-studio-dialog'
const CALLOUT_ID = 'agy-skins-update-callout'
const EXTRA_CSS_ID = 'agy-skins-host-entries-css'

const SVG_NS = 'http://www.w3.org/2000/svg'
const NAV_BASE_CLASS = 'flex items-center gap-1.5 w-full px-2 py-1 rounded-lg cursor-pointer border-none text-left transition-all outline-none'
const NAV_INACTIVE_CLASS = `${NAV_BASE_CLASS} hover:bg-sidebar-muted`
const NAV_ACTIVE_CLASS = `${NAV_BASE_CLASS} bg-sidebar-secondary`
const ICON_BASE_CLASS = 'shrink-0 transition-colors'
const ICON_INACTIVE_CLASS = `${ICON_BASE_CLASS} text-muted-foreground group-hover/nav-item:text-foreground`
const ICON_ACTIVE_CLASS = `${ICON_BASE_CLASS} text-foreground`
const SPAN_INACTIVE_CLASS = 'transition-colors select-none truncate flex-1 text-secondary-foreground group-hover/nav-item:text-foreground'
const SPAN_ACTIVE_CLASS = 'transition-colors select-none truncate flex-1 text-foreground'

function createNavIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('xmlns', SVG_NS)
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('data-agy-nav-icon', 'true')
  svg.setAttribute('class', ICON_INACTIVE_CLASS)

  const frame = document.createElementNS(SVG_NS, 'rect')
  frame.setAttribute('x', '3.75')
  frame.setAttribute('y', '3.75')
  frame.setAttribute('width', '16.5')
  frame.setAttribute('height', '16.5')
  frame.setAttribute('rx', '2')
  frame.setAttribute('stroke', 'currentColor')
  frame.setAttribute('stroke-width', '1.5')

  const sun = document.createElementNS(SVG_NS, 'circle')
  sun.setAttribute('cx', '9')
  sun.setAttribute('cy', '8.75')
  sun.setAttribute('r', '1.25')
  sun.setAttribute('fill', 'currentColor')

  const mountains = document.createElementNS(SVG_NS, 'path')
  mountains.setAttribute('d', 'M6.5 17 9.75 13.25 11.9 15.25 14.75 11.25 17.5 17Z')
  mountains.setAttribute('fill', 'currentColor')

  svg.appendChild(frame)
  svg.appendChild(sun)
  svg.appendChild(mountains)
  return svg
}

const EXTRA_HOST_CSS = `
[data-agy-native-nav-muted="true"] {
  background: transparent !important;
  background-color: transparent !important;
  box-shadow: none !important;
}
[data-agy-native-nav-muted="true"]:hover {
  background-color: var(--sidebar-muted) !important;
}
[data-agy-native-nav-muted="true"] > svg {
  color: var(--muted-foreground) !important;
}
[data-agy-native-nav-muted="true"] > span {
  color: var(--secondary-foreground) !important;
}
[data-agy-native-nav-muted="true"]:hover > svg,
[data-agy-native-nav-muted="true"]:hover > span {
  color: var(--foreground) !important;
}
#${PANE_ID} {
  padding: 20px 28px 36px;
  max-width: 860px;
  margin: 0 auto;
  color: inherit;
}
#${BACKDROP_ID} {
  position: fixed;
  inset: 0;
  z-index: 99990;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--we-modal-backdrop, rgba(15, 23, 42, 0.14));
  backdrop-filter: blur(calc(var(--we-settings-blur-px, 24px) * 0.45));
  -webkit-backdrop-filter: blur(calc(var(--we-settings-blur-px, 24px) * 0.45));
}
#${DIALOG_ID} {
  width: min(880px, 92vw);
  max-height: min(780px, 88vh);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background-color: var(--we-settings-tint, rgba(255, 255, 255, 0.78));
  background-image: linear-gradient(180deg, rgba(255, 255, 255, var(--we-sheen-top, 0.08)), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.04));
  backdrop-filter: var(--we-settings-frost, blur(24px) saturate(175%));
  -webkit-backdrop-filter: var(--we-settings-frost, blur(24px) saturate(175%));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, var(--we-highlight-alpha, 0.16)),
    inset 0 0 0 1px rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28)),
    0 24px 64px rgba(0, 0, 0, 0.30);
  color: var(--foreground, #0f172a);
}
#${DIALOG_ID} .agy-studio-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  border-bottom: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.22));
  font-size: 14px;
  font-weight: 600;
}
#${DIALOG_ID} .agy-studio-close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
}
#${DIALOG_ID} .agy-studio-close:hover {
  background: rgba(128, 128, 128, 0.14);
}
#${DIALOG_ID} .agy-studio-body {
  flex: 1;
  overflow: auto;
  padding: 18px 22px 28px;
}
.agy-nav-update-pill {
  margin-left: auto;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  padding: 2px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--we-accent, var(--primary, #4f8cff)) 18%, transparent);
  color: var(--we-accent, var(--primary, #4f8cff));
  border: 1px solid color-mix(in srgb, var(--we-accent, var(--primary, #4f8cff)) 36%, transparent);
  flex-shrink: 0;
}
@keyframes agyCalloutIn {
  from { opacity: 0; transform: translateY(10px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
#${CALLOUT_ID} {
  position: fixed;
  right: 18px;
  bottom: 20px;
  z-index: 99980;
  width: min(352px, calc(100vw - 36px));
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background-color: var(--we-floating-tint, var(--we-settings-tint, rgba(255, 255, 255, 0.84)));
  background-image: linear-gradient(180deg, rgba(255, 255, 255, var(--we-sheen-top, 0.08)), rgba(255, 255, 255, 0.025) 38%, rgba(255, 255, 255, 0.04));
  backdrop-filter: var(--we-floating-frost, var(--we-settings-frost, blur(22px) saturate(175%)));
  -webkit-backdrop-filter: var(--we-floating-frost, var(--we-settings-frost, blur(22px) saturate(175%)));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, var(--we-highlight-alpha, 0.16)),
    inset 0 0 0 1px rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28)),
    0 16px 40px rgba(0, 0, 0, 0.24);
  color: var(--foreground, #0f172a);
  font-size: 13px;
  line-height: 1.45;
  animation: agyCalloutIn 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
#${CALLOUT_ID} .agy-callout-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13.5px;
}
#${CALLOUT_ID} .agy-callout-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#${CALLOUT_ID} .agy-callout-close {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground, #64748b);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
#${CALLOUT_ID} .agy-callout-close:hover {
  background: rgba(128, 128, 128, 0.14);
  color: inherit;
}
#${CALLOUT_ID} .agy-callout-meta {
  margin-top: 6px;
  color: var(--secondary-foreground, #475569);
  font-size: 12.5px;
}
#${CALLOUT_ID} .agy-callout-notes {
  margin-top: 6px;
  color: var(--muted-foreground, #64748b);
  font-size: 12px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
#${CALLOUT_ID} .agy-callout-actions {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
#${CALLOUT_ID} .agy-callout-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(var(--we-border-rgb, 140, 148, 160), var(--we-border-alpha, 0.28));
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
#${CALLOUT_ID} .agy-callout-btn:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.12);
}
#${CALLOUT_ID} .agy-callout-btn:disabled {
  opacity: 0.6;
  cursor: default;
}
#${CALLOUT_ID} .agy-callout-btn--primary {
  background: var(--we-accent, var(--primary, #4f8cff));
  border-color: transparent;
  color: var(--we-accent-ink, #ffffff);
}
#${CALLOUT_ID} .agy-callout-btn--primary:hover:not(:disabled) {
  filter: brightness(1.06);
  background: var(--we-accent, var(--primary, #4f8cff));
}
#${CALLOUT_ID} .agy-callout-btn--ghost {
  border-color: transparent;
  color: var(--muted-foreground, #64748b);
  margin-left: auto;
}
`;

export function createHostEntries() {
  const authState = {
    runtimeOrigin: '',
    studioToken: '',
    systemLocale: '',
    hostLocale: detectHostUiLocale(),
    shortcutEnabled: true
  }

  const hostCache = {
    config: null,
    weItems: [],
    cdp: null,
    mediaOrigin: '',
    systemLocale: '',
    hostLocale: detectHostUiLocale(),
    version: '',
    update: null
  }

  const saveHostCache = next => {
    if (!next || typeof next !== 'object') return
    if (next.config) hostCache.config = next.config
    if (Array.isArray(next.weItems) && next.weItems.length) hostCache.weItems = next.weItems
    if (next.cdp) hostCache.cdp = next.cdp
    if (next.mediaOrigin) hostCache.mediaOrigin = next.mediaOrigin
    if (next.systemLocale) hostCache.systemLocale = next.systemLocale
    if (next.hostLocale) hostCache.hostLocale = next.hostLocale
    if (next.version) hostCache.version = next.version
    if (next.update) hostCache.update = next.update
  }

  let settingsActive = false
  let settingsPicker = null
  let modalPicker = null
  let observer = null
  let langObserver = null
  let boundSidebar = null
  let keyListenerAttached = false
  let syncRaf = 0
  let sessionClosedUpdateVersion = ''
  let calloutPollTimer = null
  let calloutStartedInstall = false

  const hasUndismissedUpdate = () => {
    const upd = hostCache.update
    return Boolean(
      upd &&
      upd.status === 'available' &&
      upd.version &&
      upd.version !== upd.dismissedVersion
    )
  }

  const onSidebarCaptureClick = ev => {
    const targetBtn = ev.target?.closest?.('button')
    if (targetBtn && targetBtn.id !== NAV_ID && settingsActive) {
      deactivateSettingsPane()
    }
  }

  const getAuth = () => ({
    origin: authState.runtimeOrigin,
    studioToken: authState.studioToken,
    systemLocale: authState.systemLocale,
    hostLocale: authState.hostLocale || hostCache.hostLocale || detectHostUiLocale()
  })

  const getT = () => createTranslator(
    hostCache.config?.uiLanguage || 'auto',
    authState.systemLocale || hostCache.systemLocale || '',
    authState.hostLocale || hostCache.hostLocale || detectHostUiLocale()
  )

  const ensureExtraCss = () => {
    ensureWePickerStyles(document)
    let styleEl = document.getElementById(EXTRA_CSS_ID)
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = EXTRA_CSS_ID
      document.head.appendChild(styleEl)
    }
    if (styleEl.textContent !== EXTRA_HOST_CSS) {
      styleEl.textContent = EXTRA_HOST_CSS
      if (styleEl.dataset) styleEl.dataset.cssReady = '1'
    }
  }

  const syncNavButtonClasses = (navBtn, active) => {
    if (!navBtn) return
    const wantCls = active ? NAV_ACTIVE_CLASS : NAV_INACTIVE_CLASS
    const wantIconCls = active ? ICON_ACTIVE_CLASS : ICON_INACTIVE_CLASS
    const wantSpanCls = active ? SPAN_ACTIVE_CLASS : SPAN_INACTIVE_CLASS
    const wantLabel = getT()('navSettingsLabel')
    if (navBtn.className !== wantCls) navBtn.className = wantCls
    if (active) navBtn.setAttribute('aria-current', 'page')
    else navBtn.removeAttribute?.('aria-current')

    let span = navBtn.querySelector?.('[data-agy-nav-label="true"]') || navBtn.querySelector?.('span') || null
    let icon = navBtn.querySelector?.('[data-agy-nav-icon="true"]') || navBtn.querySelector?.('svg') || null
    if (!icon) {
      icon = createNavIcon()
      if (span && navBtn.insertBefore) navBtn.insertBefore(icon, span)
      else navBtn.appendChild(icon)
    }
    if (!span) {
      span = document.createElement('span')
      if (span.dataset) span.dataset.agyNavLabel = 'true'
      navBtn.appendChild(span)
    } else if (span.dataset && span.dataset.agyNavLabel !== 'true') {
      span.dataset.agyNavLabel = 'true'
    }

    if (icon.getAttribute?.('class') !== wantIconCls) {
      icon.setAttribute('class', wantIconCls)
    }
    if (span.className !== wantSpanCls) span.className = wantSpanCls
    if (span.textContent !== wantLabel) span.textContent = wantLabel

    let badge = navBtn.querySelector?.('[data-agy-nav-badge="true"]') || null
    if (hasUndismissedUpdate()) {
      const wantBadge = getT()('updateBadgeShort')
      if (!badge) {
        badge = document.createElement('span')
        badge.className = 'agy-nav-update-pill'
        if (badge.dataset) badge.dataset.agyNavBadge = 'true'
        navBtn.appendChild(badge)
      }
      if (badge.textContent !== wantBadge) badge.textContent = wantBadge
    } else if (badge) {
      badge.remove()
    }

    if (active) navBtn.dataset.agyNavActive = 'true'
    else delete navBtn.dataset.agyNavActive
  }

  const findSettingsScroller = sidebar => {
    const modal = sidebar?.closest('.settings-modal-container') || sidebar?.parentElement?.parentElement
    if (!modal) return null
    const candidates = [...modal.querySelectorAll('.overflow-auto')]
    return candidates.find(el => el !== sidebar && !sidebar.contains(el)) || sidebar.nextElementSibling || null
  }

  const hideNativeChildren = (scroller, hide) => {
    if (!scroller) return
    for (const child of scroller.children) {
      if (child.id === PANE_ID) continue
      if (hide) {
        if (!child.dataset.agyPrevDisplay) {
          child.dataset.agyPrevDisplay = child.style.display || '__empty__'
        }
        if (child.style.display !== 'none') child.style.display = 'none'
      } else if (child.dataset.agyPrevDisplay !== undefined) {
        const prev = child.dataset.agyPrevDisplay
        child.style.display = prev === '__empty__' ? '' : prev
        delete child.dataset.agyPrevDisplay
      }
    }
  }

  const setNativeNavMuted = (sidebar, mute) => {
    if (!sidebar) return
    for (const btn of sidebar.querySelectorAll('button')) {
      if (btn.id === NAV_ID) continue
      if (mute) {
        if (btn.dataset.agyNativeNavMuted !== 'true') btn.dataset.agyNativeNavMuted = 'true'
      } else if (btn.dataset.agyNativeNavMuted !== undefined) {
        delete btn.dataset.agyNativeNavMuted
      }
    }
  }

  const deactivateSettingsPane = () => {
    settingsActive = false
    const navBtn = document.getElementById(NAV_ID)
    syncNavButtonClasses(navBtn, false)
    const pane = document.getElementById(PANE_ID)
    if (pane && pane.style.display !== 'none') pane.style.display = 'none'
    const sidebar = document.querySelector('[data-testid="settings-sidebar"]')
    if (sidebar) {
      setNativeNavMuted(sidebar, false)
      hideNativeChildren(findSettingsScroller(sidebar), false)
    }
  }

  const activateSettingsPane = sidebar => {
    ensureExtraCss()
    const scroller = findSettingsScroller(sidebar)
    if (!scroller) return

    settingsActive = true
    syncNavButtonClasses(document.getElementById(NAV_ID), true)
    setNativeNavMuted(sidebar, true)
    hideNativeChildren(scroller, true)

    let pane = document.getElementById(PANE_ID)
    if (!pane || pane.parentElement !== scroller) {
      if (settingsPicker) {
        settingsPicker.destroy()
        settingsPicker = null
      }
      pane = document.createElement('div')
      pane.id = PANE_ID
      scroller.appendChild(pane)
    }
    if (pane.style.display === 'none') pane.style.display = ''
    if (!settingsPicker) {
      settingsPicker = mountWePicker(pane, {
        embed: 'settings',
        getAuth,
        initialData: hostCache,
        onStateCache: saveHostCache
      })
    }
  }

  const ensureSettingsNav = () => {
    const sidebar = document.querySelector('[data-testid="settings-sidebar"]')
    if (!sidebar) {
      if (settingsPicker) {
        settingsPicker.destroy()
        settingsPicker = null
      }
      settingsActive = false
      return
    }

    ensureExtraCss()
    let navBtn = document.getElementById(NAV_ID)
    const appearanceAnchor = sidebar.querySelector('[data-testid="settings-nav-item-Appearance"]')

    if (!navBtn) {
      navBtn = document.createElement('button')
      navBtn.type = 'button'
      navBtn.id = NAV_ID
      navBtn.setAttribute('data-testid', 'settings-nav-item-Wallpaper')
      navBtn.appendChild(createNavIcon())
      const span = document.createElement('span')
      if (span.dataset) span.dataset.agyNavLabel = 'true'
      navBtn.appendChild(span)
      syncNavButtonClasses(navBtn, settingsActive)

      navBtn.addEventListener('click', e => {
        e.preventDefault()
        e.stopPropagation()
        activateSettingsPane(sidebar)
      })

      if (boundSidebar !== sidebar) {
        boundSidebar?.removeEventListener?.('click', onSidebarCaptureClick, true)
        sidebar.addEventListener?.('click', onSidebarCaptureClick, true)
        boundSidebar = sidebar
      }
    } else {
      syncNavButtonClasses(navBtn, settingsActive)
      if (boundSidebar !== sidebar) {
        boundSidebar?.removeEventListener?.('click', onSidebarCaptureClick, true)
        sidebar.addEventListener?.('click', onSidebarCaptureClick, true)
        boundSidebar = sidebar
      }
    }

    const anchorWrap = appearanceAnchor?.closest?.('.group\\/nav-item') ||
      (appearanceAnchor?.parentElement?.className?.includes?.('group/nav-item') ? appearanceAnchor.parentElement : null)

    if (anchorWrap) {
      let navWrap = document.getElementById(NAV_WRAP_ID)
      if (!navWrap) {
        navWrap = document.createElement('div')
        navWrap.id = NAV_WRAP_ID
        navWrap.className = anchorWrap.className || 'relative group/nav-item mx-2'
      }
      if (!navWrap.contains(navBtn)) navWrap.appendChild(navBtn)
      if (!sidebar.contains(navWrap)) {
        anchorWrap.insertAdjacentElement('afterend', navWrap)
      }
    } else if (!sidebar.contains(navBtn)) {
      if (appearanceAnchor) appearanceAnchor.insertAdjacentElement('afterend', navBtn)
      else sidebar.appendChild(navBtn)
    }

    if (settingsActive) {
      const pane = document.getElementById(PANE_ID)
      const scroller = findSettingsScroller(sidebar)
      const needsSync = !pane || !pane.isConnected || pane.style.display === 'none' ||
        Boolean(scroller && [...scroller.children].some(c => c.id !== PANE_ID && c.style.display !== 'none'))
      if (needsSync) activateSettingsPane(sidebar)
    }
  }

  const closeStudioDialog = () => {
    const backdrop = document.getElementById(BACKDROP_ID)
    if (modalPicker) {
      modalPicker.destroy()
      modalPicker = null
    }
    if (backdrop) backdrop.remove()
  }

  const syncStudioHeader = () => {
    const dialog = document.getElementById(DIALOG_ID)
    if (!dialog) return
    const t = getT()
    const titleEl = dialog.querySelector?.('[data-agy-studio-title="true"]')
    const closeBtn = dialog.querySelector?.('.agy-studio-close')
    const wantTitle = t('navSettingsLabel')
    const wantCloseLabel = t('closeDialog')
    if (titleEl && titleEl.textContent !== wantTitle) titleEl.textContent = wantTitle
    if (closeBtn && closeBtn.getAttribute?.('aria-label') !== wantCloseLabel) {
      closeBtn.setAttribute('aria-label', wantCloseLabel)
    }
  }

  const openStudioDialog = ({ initialTab = '' } = {}) => {
    if (document.getElementById(BACKDROP_ID)) {
      if (initialTab && modalPicker?.store) {
        modalPicker.store.state.tab = initialTab
        modalPicker.store.notify()
        return
      }
      closeStudioDialog()
      return
    }
    ensureExtraCss()
    const t = getT()
    const backdrop = document.createElement('div')
    backdrop.id = BACKDROP_ID
    const dialog = document.createElement('div')
    dialog.id = DIALOG_ID

    const head = document.createElement('div')
    head.className = 'agy-studio-head'
    const title = document.createElement('span')
    if (title.dataset) title.dataset.agyStudioTitle = 'true'
    title.textContent = t('navSettingsLabel')
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'agy-studio-close'
    closeBtn.textContent = '×'
    closeBtn.setAttribute('aria-label', t('closeDialog'))
    closeBtn.addEventListener('click', closeStudioDialog)
    head.appendChild(title)
    head.appendChild(closeBtn)

    const body = document.createElement('div')
    body.className = 'agy-studio-body'

    dialog.appendChild(head)
    dialog.appendChild(body)
    backdrop.appendChild(dialog)
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeStudioDialog()
    })
    document.body.appendChild(backdrop)

    modalPicker = mountWePicker(body, {
      embed: 'modal',
      getAuth,
      initialData: hostCache,
      onStateCache: saveHostCache,
      initialTab
    })
  }

  const stopCalloutPoll = () => {
    if (calloutPollTimer) {
      clearInterval(calloutPollTimer)
      calloutPollTimer = null
    }
  }

  const callStudioApi = async (action, body = {}) => {
    if (!authState.runtimeOrigin || !authState.studioToken || typeof fetch !== 'function') return null
    const res = await fetch(`${authState.runtimeOrigin}/studio-api/${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-agy-studio-token': authState.studioToken
      },
      body: JSON.stringify(body)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  }

  const statusLabelForInstall = (t, st) => ({
    preparing: t('updateStatusPreparing'),
    downloading: t('updateStatusDownloading'),
    verifying: t('updateStatusVerifying'),
    installing: t('updateStatusInstalling'),
    completed: t('updateStatusCompleted'),
    failed: t('updateStatusFailed')
  }[st] || '')

  const pollCalloutStatus = () => {
    if (calloutPollTimer) return
    calloutPollTimer = setInterval(async () => {
      try {
        const res = await callStudioApi('update-status', {})
        if (res?.update) {
          hostCache.update = res.update
          const st = res.update.installState?.status || 'idle'
          if (!['preparing', 'downloading', 'verifying', 'installing'].includes(st)) {
            stopCalloutPoll()
          }
          syncNavButtonClasses(document.getElementById(NAV_ID), settingsActive)
          syncUpdateCallout()
        }
      } catch {
        // Sidecar reloads after install; continue polling until reconnected or destroyed
      }
    }, 600)
  }

  const syncUpdateCallout = () => {
    const upd = hostCache.update
    const installState = upd?.installState || { status: 'idle' }
    const st = installState.status || 'idle'
    const activeInstall = ['preparing', 'downloading', 'verifying', 'installing'].includes(st)
    const activeResult = calloutStartedInstall && ['completed', 'failed'].includes(st)
    const bannerAllowed = hostCache.config?.updateNotifyBanner !== false
    const shouldShow = Boolean(
      document.body &&
      bannerAllowed &&
      upd &&
      ((hasUndismissedUpdate() && sessionClosedUpdateVersion !== upd.version) || activeInstall || activeResult)
    )

    const existing = document.getElementById(CALLOUT_ID)
    if (!shouldShow) {
      if (existing) existing.remove()
      if (!activeInstall) stopCalloutPoll()
      return
    }

    ensureExtraCss()
    const t = getT()
    const targetVer = upd.version || installState.version || ''
    const curVer = upd.currentVersion || hostCache.version || ''

    const callout = existing || document.createElement('div')
    if (!existing) {
      callout.id = CALLOUT_ID
      callout.setAttribute('role', 'status')
      document.body.appendChild(callout)
    }

    const head = document.createElement('div')
    head.className = 'agy-callout-head'
    const icon = createNavIcon()
    const title = document.createElement('span')
    title.className = 'agy-callout-title'
    title.textContent = t('updateAvailableTitle', targetVer)
    const closeBtn = document.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'agy-callout-close'
    closeBtn.textContent = '×'
    closeBtn.setAttribute('aria-label', t('closeDialog'))
    closeBtn.addEventListener('click', () => {
      sessionClosedUpdateVersion = targetVer
      calloutStartedInstall = false
      stopCalloutPoll()
      callout.remove()
    })
    head.appendChild(icon)
    head.appendChild(title)
    head.appendChild(closeBtn)

    const meta = document.createElement('div')
    meta.className = 'agy-callout-meta'
    const statusText = statusLabelForInstall(t, st)
    if (st === 'failed' && installState.error) {
      meta.textContent = `${statusText}: ${installState.error}`
    } else if (statusText && (activeInstall || activeResult)) {
      meta.textContent = statusText
    } else if (!upd.canInstall && upd.isDevCheckout) {
      meta.textContent = `v${curVer} → v${targetVer} · ${t('updateDevCheckoutHint')}`
    } else {
      meta.textContent = `v${curVer} → v${targetVer}`
    }

    const children = [head, meta]
    if (upd.notes && !activeInstall && st !== 'completed') {
      const notes = document.createElement('div')
      notes.className = 'agy-callout-notes'
      notes.textContent = String(upd.notes).replace(/[#>*_`]+/g, ' ').replace(/\s+/g, ' ').trim()
      if (notes.textContent) children.push(notes)
    }

    const actions = document.createElement('div')
    actions.className = 'agy-callout-actions'

    if (upd.canInstall && st !== 'completed') {
      const updateBtn = document.createElement('button')
      updateBtn.type = 'button'
      updateBtn.className = 'agy-callout-btn agy-callout-btn--primary'
      updateBtn.disabled = activeInstall
      updateBtn.textContent = activeInstall
        ? statusText
        : (st === 'failed' ? t('updateRetryBtn') : t('updateNowBtn'))
      updateBtn.addEventListener('click', async () => {
        calloutStartedInstall = true
        updateBtn.disabled = true
        try {
          const res = await callStudioApi('update-install', { version: targetVer })
          if (res?.update) hostCache.update = res.update
          if (res?.ok === false && res?.error) {
            hostCache.update = {
              ...(hostCache.update || upd),
              installState: { status: 'failed', version: targetVer, error: res.error }
            }
          } else {
            pollCalloutStatus()
          }
        } catch (err) {
          hostCache.update = {
            ...(hostCache.update || upd),
            installState: { status: 'failed', version: targetVer, error: String(err?.message || err) }
          }
        }
        syncUpdateCallout()
      })
      actions.appendChild(updateBtn)
    }

    const detailsBtn = document.createElement('button')
    detailsBtn.type = 'button'
    detailsBtn.className = 'agy-callout-btn'
    detailsBtn.textContent = t('updateDetailsBtn')
    detailsBtn.addEventListener('click', () => {
      openStudioDialog({ initialTab: 'about' })
    })
    actions.appendChild(detailsBtn)

    if (!activeInstall && st !== 'completed' && targetVer) {
      const dismissBtn = document.createElement('button')
      dismissBtn.type = 'button'
      dismissBtn.className = 'agy-callout-btn agy-callout-btn--ghost'
      dismissBtn.textContent = t('updateDismissBtn')
      dismissBtn.addEventListener('click', () => {
        calloutStartedInstall = false
        stopCalloutPoll()
        hostCache.update = { ...(hostCache.update || upd), dismissedVersion: targetVer }
        syncNavButtonClasses(document.getElementById(NAV_ID), settingsActive)
        syncUpdateCallout()
        settingsPicker?.syncExternal({ update: hostCache.update })
        modalPicker?.syncExternal({ update: hostCache.update })
        void callStudioApi('update-dismiss', { version: targetVer }).then(res => {
          if (res?.update) {
            hostCache.update = res.update
            syncNavButtonClasses(document.getElementById(NAV_ID), settingsActive)
            syncUpdateCallout()
          }
        }).catch(() => {})
      })
      actions.appendChild(dismissBtn)
    }

    children.push(actions)
    callout.replaceChildren(...children)
  }

  const handleGlobalKeyDown = e => {
    if (e.key === 'Escape' && document.getElementById(BACKDROP_ID)) {
      closeStudioDialog()
      return
    }
    if (!authState.shortcutEnabled) return
    if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === 'W' || e.key === 'w')) {
      e.preventDefault()
      openStudioDialog()
    }
  }

  const isInternalPluginMutation = mutations => {
    const pane = document.getElementById(PANE_ID)
    const studio = document.getElementById(BACKDROP_ID)
    const callout = document.getElementById(CALLOUT_ID)
    const backdrop = document.getElementById('agy-skins-backdrop-root')
    const fxCanvas = document.getElementById('agy-skins-fx-canvas')
    const ctxMenu = document.getElementById('agy-skins-context-menu')
    const ctxSub = document.getElementById('agy-skins-context-submenu')
    return mutations.every(m => {
      const t = m.target
      return Boolean(
        (pane && pane.contains(t)) ||
        (studio && studio.contains(t)) ||
        (callout && callout.contains(t)) ||
        (backdrop && backdrop.contains(t)) ||
        (fxCanvas && fxCanvas === t) ||
        (ctxMenu && ctxMenu.contains(t)) ||
        (ctxSub && ctxSub.contains(t))
      )
    })
  }

  const scheduleSync = mutations => {
    if (Array.isArray(mutations) && mutations.length && isInternalPluginMutation(mutations)) return
    if (syncRaf) return
    syncRaf = requestAnimationFrame(() => {
      syncRaf = 0
      ensureSettingsNav()
    })
  }

  const startObserving = () => {
    if (!observer && typeof MutationObserver === 'function') {
      ensureExtraCss()
      observer = new MutationObserver(scheduleSync)
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true })
    }
    if (!langObserver && typeof MutationObserver === 'function' && document.documentElement) {
      langObserver = new MutationObserver(() => {
        const nextLocale = detectHostUiLocale()
        if (nextLocale) {
          authState.hostLocale = nextLocale
          hostCache.hostLocale = nextLocale
        }
        syncNavButtonClasses(document.getElementById(NAV_ID), settingsActive)
        syncStudioHeader()
        syncUpdateCallout()
        settingsPicker?.syncExternal({ hostLocale: nextLocale })
        modalPicker?.syncExternal({ hostLocale: nextLocale })
      })
      langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
    }
    if (!keyListenerAttached && typeof window !== 'undefined') {
      window.addEventListener('keydown', handleGlobalKeyDown)
      keyListenerAttached = true
    }
    ensureSettingsNav()
  }

  return {
    start() {
      startObserving()
    },
    update(opts = {}) {
      if (opts.runtimeOrigin) {
        authState.runtimeOrigin = opts.runtimeOrigin
        hostCache.mediaOrigin = opts.runtimeOrigin
      }
      if (opts.studioToken) authState.studioToken = opts.studioToken
      if (opts.systemLocale) {
        authState.systemLocale = opts.systemLocale
        hostCache.systemLocale = opts.systemLocale
      }
      const nextHostLocale = opts.hostLocale || detectHostUiLocale()
      if (nextHostLocale) {
        authState.hostLocale = nextHostLocale
        hostCache.hostLocale = nextHostLocale
      }
      if (opts.config) hostCache.config = opts.config
      if (opts.cdp) hostCache.cdp = opts.cdp
      if (opts.version) hostCache.version = opts.version
      if (opts.update) hostCache.update = opts.update
      if (opts.shortcutEnabled !== undefined) authState.shortcutEnabled = opts.shortcutEnabled !== false
      startObserving()
      syncNavButtonClasses(document.getElementById(NAV_ID), settingsActive)
      syncStudioHeader()
      syncUpdateCallout()
      const syncPayload = {
        systemLocale: authState.systemLocale,
        hostLocale: authState.hostLocale || detectHostUiLocale(),
        cdp: opts.cdp,
        version: hostCache.version,
        update: hostCache.update,
        uiLanguage: opts.config?.uiLanguage
      }
      settingsPicker?.syncExternal(syncPayload)
      modalPicker?.syncExternal(syncPayload)
    },
    destroy() {
      if (syncRaf) cancelAnimationFrame(syncRaf)
      stopCalloutPoll()
      observer?.disconnect()
      observer = null
      langObserver?.disconnect()
      langObserver = null
      boundSidebar?.removeEventListener?.('click', onSidebarCaptureClick, true)
      boundSidebar = null
      if (keyListenerAttached) {
        window.removeEventListener('keydown', handleGlobalKeyDown)
        keyListenerAttached = false
      }
      deactivateSettingsPane()
      settingsPicker?.destroy()
      settingsPicker = null
      document.getElementById(NAV_ID)?.remove?.()
      document.getElementById(NAV_WRAP_ID)?.remove?.()
      document.getElementById(PANE_ID)?.remove?.()
      document.getElementById(CALLOUT_ID)?.remove?.()
      closeStudioDialog()
      document.getElementById(EXTRA_CSS_ID)?.remove()
      document.getElementById('agy-skins-picker-css')?.remove()
    }
  }
}

export class HostEntries {
  constructor() {
    this._impl = createHostEntries()
  }
  start() {
    return this._impl.start()
  }
  update(opts) {
    return this._impl.update(opts)
  }
  destroy() {
    return this._impl.destroy()
  }
}
