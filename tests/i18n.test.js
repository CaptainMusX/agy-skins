import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SETTINGS_SIDEBAR_LABEL,
  SETTINGS_SIDEBAR_LABELS,
  detectHostUiLocale,
  resolveLanguage,
  createTranslator
} from '../src/shared/i18n.js'

test('detectHostUiLocale prioritizes chrome.i18n.getUILanguage > documentElement.lang > __AGY_SKINS_HOST_LOCALE__', () => {
  const prevChrome = globalThis.chrome
  const prevDoc = globalThis.document
  const prevHostLocale = globalThis.__AGY_SKINS_HOST_LOCALE__
  try {
    globalThis.chrome = { i18n: { getUILanguage: () => 'en' } }
    globalThis.document = { documentElement: { lang: 'zh-CN' } }
    globalThis.__AGY_SKINS_HOST_LOCALE__ = 'zh-TW'
    assert.equal(detectHostUiLocale(), 'en')

    delete globalThis.chrome
    assert.equal(detectHostUiLocale(), 'zh-CN')

    globalThis.document = { documentElement: { lang: '' } }
    assert.equal(detectHostUiLocale(), 'zh-TW')

    delete globalThis.__AGY_SKINS_HOST_LOCALE__
    delete globalThis.document
    assert.equal(detectHostUiLocale(), '')
  } finally {
    if (prevChrome !== undefined) globalThis.chrome = prevChrome
    else delete globalThis.chrome
    if (prevDoc !== undefined) globalThis.document = prevDoc
    else delete globalThis.document
    if (prevHostLocale !== undefined) globalThis.__AGY_SKINS_HOST_LOCALE__ = prevHostLocale
    else delete globalThis.__AGY_SKINS_HOST_LOCALE__
  }
})

test('resolveLanguage prioritizes Antigravity UI language over OS locale and allows explicit overrides', () => {
  const prevChrome = globalThis.chrome
  const prevDoc = globalThis.document
  const prevHostLocale = globalThis.__AGY_SKINS_HOST_LOCALE__
  try {
    globalThis.chrome = { i18n: { getUILanguage: () => 'en' } }
    globalThis.document = { documentElement: { lang: 'en' } }
    assert.equal(resolveLanguage('auto', 'zh-CN'), 'en')

    globalThis.chrome = { i18n: { getUILanguage: () => 'zh-CN' } }
    globalThis.document = { documentElement: { lang: 'zh-CN' } }
    assert.equal(resolveLanguage('auto', 'en-US'), 'zh')

    globalThis.chrome = { i18n: { getUILanguage: () => 'zh-TW' } }
    assert.equal(resolveLanguage('auto', 'en-US'), 'zh')

    // Explicit hostLocale argument overrides static iframe html lang="en"
    delete globalThis.chrome
    globalThis.document = { documentElement: { lang: 'en' } }
    assert.equal(resolveLanguage('auto', 'en-US', 'zh-CN'), 'zh')
    assert.equal(resolveLanguage('auto', 'zh-CN', 'en'), 'en')

    // Explicit user overrides always win
    assert.equal(resolveLanguage('zh', 'en-US', 'en'), 'zh')
    assert.equal(resolveLanguage('en', 'zh-CN', 'zh-CN'), 'en')

    // Fallback to systemLocale when no host signals exist
    globalThis.document = { documentElement: { lang: '' } }
    delete globalThis.__AGY_SKINS_HOST_LOCALE__
    assert.equal(resolveLanguage('auto', 'zh-CN', ''), 'zh')
    assert.equal(resolveLanguage('auto', 'zh-Hans-CN', ''), 'zh')
    assert.equal(resolveLanguage('auto', 'en-US', ''), 'en')
  } finally {
    if (prevChrome !== undefined) globalThis.chrome = prevChrome
    else delete globalThis.chrome
    if (prevDoc !== undefined) globalThis.document = prevDoc
    else delete globalThis.document
    if (prevHostLocale !== undefined) globalThis.__AGY_SKINS_HOST_LOCALE__ = prevHostLocale
    else delete globalThis.__AGY_SKINS_HOST_LOCALE__
  }
})

test('resolveLanguage defaults to en when no host, OS, or browser locale signals exist', () => {
  const prevChrome = globalThis.chrome
  const prevDoc = globalThis.document
  const prevNav = globalThis.navigator
  const prevLocale = globalThis.__AGY_SKINS_SYSTEM_LOCALE__
  const prevHostLocale = globalThis.__AGY_SKINS_HOST_LOCALE__
  const prevIntl = globalThis.Intl
  try {
    delete globalThis.chrome
    delete globalThis.document
    delete globalThis.__AGY_SKINS_SYSTEM_LOCALE__
    delete globalThis.__AGY_SKINS_HOST_LOCALE__
    Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true })
    Object.defineProperty(globalThis, 'Intl', { value: undefined, configurable: true })
    assert.equal(resolveLanguage('auto', '', ''), 'en')
  } finally {
    if (prevChrome !== undefined) globalThis.chrome = prevChrome
    globalThis.document = prevDoc
    Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true })
    if (prevLocale !== undefined) globalThis.__AGY_SKINS_SYSTEM_LOCALE__ = prevLocale
    if (prevHostLocale !== undefined) globalThis.__AGY_SKINS_HOST_LOCALE__ = prevHostLocale
    Object.defineProperty(globalThis, 'Intl', { value: prevIntl, configurable: true })
  }
})

test('createTranslator provides localized sidebar labels and shared UI tooltips', () => {
  assert.equal(SETTINGS_SIDEBAR_LABEL, 'Wallpaper')
  assert.deepEqual(SETTINGS_SIDEBAR_LABELS, { en: 'Wallpaper', zh: '壁纸' })
  const tZh = createTranslator('zh', 'en-US')
  const tEn = createTranslator('en', 'zh-CN')
  assert.equal(tZh('navSettingsLabel'), '壁纸')
  assert.equal(tEn('navSettingsLabel'), 'Wallpaper')
  assert.equal(tZh('wallpaperEngineTitle'), '壁纸引擎')
  assert.equal(tEn('wallpaperEngineTitle'), 'Wallpaper Engine')
  assert.equal(tZh('propSchemeColor'), '主题色')
  assert.equal(tEn('propSchemeColor'), 'Scheme color')
  for (const key of ['syncingStatus', 'resetModuleTitle', 'customColorTitle', 'closeDialog']) {
    assert.ok(tZh(key) && tZh(key) !== key, `Missing zh translation for ${key}`)
    assert.ok(tEn(key) && tEn(key) !== key, `Missing en translation for ${key}`)
    assert.notEqual(tZh(key), tEn(key), `Expected distinct zh/en translation for ${key}`)
  }
})
