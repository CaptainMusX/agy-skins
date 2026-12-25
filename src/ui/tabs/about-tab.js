/**
 * About tab ('关于'): Version, built-in GitHub updater & release notes,
 * repository link & open-source credits.
 */
import { el, sectionHead, switchRow } from '../panel-api.js'

const REPO_URL = 'https://github.com/CaptainMusX/agy-skins'
const UPSTREAM_DSH_URL = 'https://github.com/elysia395/dsh-wallpaper-engine'

function isSafeGithubHref(raw) {
  try {
    const u = new URL(String(raw || ''))
    return u.protocol === 'https:' && u.hostname.toLowerCase() === 'github.com'
  } catch {
    return false
  }
}

function formatCheckedTime(ms, isZh) {
  if (!ms || !Number.isFinite(ms)) return ''
  try {
    return new Intl.DateTimeFormat(isZh ? 'zh-CN' : 'en-US', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ms))
  } catch {
    return ''
  }
}

export function renderAboutTab(store) {
  const { config, update, updateChecking } = store.state
  const t = store.getT()
  const isZh = store.isZh()
  const curVer = store.state.version || update?.currentVersion || '2.3.0'
  const installState = update?.installState || { status: 'idle' }
  const instStatus = installState.status || 'idle'
  const activeInstall = ['preparing', 'downloading', 'verifying', 'installing'].includes(instStatus)
  const hasAvailable = update?.status === 'available' && Boolean(update.version)

  const installMsg = {
    preparing: t('updateStatusPreparing'),
    downloading: t('updateStatusDownloading'),
    verifying: t('updateStatusVerifying'),
    installing: t('updateStatusInstalling'),
    completed: t('updateStatusCompleted'),
    failed: installState.error ? `${t('updateStatusFailed')}: ${installState.error}` : t('updateStatusFailed')
  }[instStatus] || ''

  let statusText = ''
  if (activeInstall || instStatus === 'completed' || instStatus === 'failed') {
    statusText = installMsg
  } else if (hasAvailable) {
    statusText = update.isDevCheckout
      ? `${t('updateAvailableTitle', update.version)} · ${t('updateDevCheckoutHint')}`
      : t('updateAvailableTitle', update.version)
  } else if (update?.status === 'current') {
    statusText = t('updateUpToDate')
  } else if (update?.status === 'rate-limited') {
    statusText = t('updateRateLimited')
  } else if (update?.status === 'error') {
    statusText = t('updateCheckFailed')
  }

  const checkedStr = formatCheckedTime(update?.checkedAtMs, isZh)
  const fullStatusLine = [statusText, checkedStr ? t('updateLastChecked', checkedStr) : '']
    .filter(Boolean)
    .join(' · ')

  const actionNodes = []
  if (hasAvailable && update.canInstall && instStatus !== 'completed') {
    actionNodes.push(
      el('button', {
        type: 'button',
        className: 'we-picker__btn we-picker__btn--primary',
        disabled: activeInstall || updateChecking,
        onClick: () => void store.installUpdate()
      }, activeInstall
        ? installMsg
        : (instStatus === 'failed' ? t('updateRetryBtn') : t('updateToVersion', update.version)))
    )
  }

  actionNodes.push(
    el('button', {
      type: 'button',
      className: 'we-picker__btn',
      disabled: updateChecking || activeInstall,
      onClick: () => void store.checkForUpdates(true)
    }, updateChecking
      ? t('updateChecking')
      : (update?.checkedAtMs || hasAvailable ? t('updateRecheckBtn') : t('updateCheckBtn')))
  )

  if (hasAvailable && isSafeGithubHref(update.releaseUrl)) {
    actionNodes.push(
      el('a', {
        href: update.releaseUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'we-picker__btn we-update-link'
      }, `${t('updateReleasePage')} ↗`)
    )
  }

  return el('div', { className: 'we-tabpanel we-about__lead' },
    el('div', { className: 'we-picker__section we-update-card' },
      sectionHead({ title: t('updateCardTitle') }),
      el('div', { className: 'we-update-head' },
        el('div', { className: 'we-update-ver-wrap' },
          el('span', { className: 'we-update-ver' }, `v${curVer}`),
          fullStatusLine ? el('span', { className: 'we-update-status' }, fullStatusLine) : null
        ),
        el('div', { className: 'we-picker__row' }, actionNodes)
      ),
      hasAvailable && update.notes ? el('details', {
        className: 'we-update-notes-box',
        open: Boolean(store.state.updateNotesOpen),
        onToggle: e => { store.state.updateNotesOpen = Boolean(e.currentTarget.open) }
      },
        el('summary', { className: 'we-update-notes-summary' }, t('updateReleaseNotes')),
        el('pre', { className: 'we-update-notes' }, update.notes)
      ) : null,
      switchRow({
        label: t('updateAutoCheck'),
        hint: t('updateAutoCheckDesc'),
        checked: config.autoCheckUpdates !== false,
        onChange: v => void store.updateConfig({ autoCheckUpdates: v }, { rerender: false })
      }),
      switchRow({
        label: t('updateNotifyBanner'),
        hint: t('updateNotifyBannerDesc'),
        checked: config.updateNotifyBanner !== false,
        onChange: v => void store.updateConfig({ updateNotifyBanner: v }, { rerender: false })
      })
    ),
    el('p', { className: 'we-about__p' },
      isZh
        ? `Wallpaper Engine (agy-skins) v${curVer} —— 专为 Google Antigravity 打造的纯净动态壁纸与全组件统一 iOS 液态玻璃 UI 插件。`
        : `Wallpaper Engine (agy-skins) v${curVer} — Wallpaper Engine & full-surface unified iOS Liquid Glass skin system for Google Antigravity.`
    ),
    el('p', { className: 'we-about__p' },
      isZh
        ? '架构特点：WebWallGL 3.0.1 实时 Scene/Web 渲染、HMAC-SHA256 签名本地回环 HTTP 206 流媒体、零 BypassCSP、整窗与右键/浮层/Tooltip 一体化两段可读性玻璃、自动跟随 Antigravity 界面语言与原生设置导航融合（无 iframe 嵌套）。'
        : 'Architecture: WebWallGL 3.0.1 live Scene/Web runtime, HMAC-signed loopback HTTP 206 streaming, zero BypassCSP, full-surface two-stage readability Liquid Glass (including context menus, tooltips & popovers), native host-DOM settings integration, and automatic Antigravity UI language sync.'
    ),
    el('div', { className: 'we-picker__section' },
      el('span', { className: 'we-picker__ctl-label' }, isZh ? '项目仓库 (MIT License)' : 'Repository (MIT License)'),
      el('div', { className: 'we-picker__row' },
        el('span', { className: 'we-about__url', style: { flex: '1' } }, REPO_URL),
        el('button', {
          type: 'button',
          className: 'we-picker__btn',
          onClick: () => {
            void navigator.clipboard?.writeText(REPO_URL)
            store.showToast(isZh ? '已复制 GitHub 仓库地址' : 'Repository URL copied')
          }
        }, isZh ? '复制链接' : 'Copy')
      )
    ),
    el('div', { className: 'we-picker__section' },
      el('span', { className: 'we-picker__ctl-label' }, isZh ? '开源致谢与版权归属（MIT License）' : 'Open-Source Attributions & Licenses (MIT)'),
      el('p', { className: 'we-about__p' },
        isZh
          ? '• 本项目基于 elysia395/dsh-wallpaper-engine（MIT License · Copyright © 2026 elysia395）改写适配，界面组件与两段可读性液态玻璃色板均保留上游完整 MIT 授权与署名。'
          : '• Adapted from elysia395/dsh-wallpaper-engine (MIT License · Copyright © 2026 elysia395), retaining full upstream copyright and MIT permission notices.'
      ),
      el('div', { className: 'we-picker__row' },
        el('span', { className: 'we-about__url', style: { flex: '1' } }, UPSTREAM_DSH_URL),
        el('button', {
          type: 'button',
          className: 'we-picker__btn',
          onClick: () => {
            void navigator.clipboard?.writeText(UPSTREAM_DSH_URL)
            store.showToast(isZh ? '已复制上游项目地址' : 'Upstream URL copied')
          }
        }, isZh ? '复制上游' : 'Copy')
      ),
      el('p', { className: 'we-about__p' },
        isZh
          ? '• Wallpaper Engine .pkg 场景解析与 WebGL 2 渲染采用 oneincase/webwallgl v3.0.1（MIT License · Copyright © 2026 oneincase）。'
          : '• Scene (.pkg) parsing & WebGL 2 runtime powered by oneincase/webwallgl v3.0.1 (MIT License · Copyright © 2026 oneincase).'
      )
    )
  )
}
