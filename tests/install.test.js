import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DIST_DIR, hasPrebuiltDist } from '../scripts/build.mjs'
import { installLocal } from '../scripts/install.mjs'

const ROOT = resolve(import.meta.dirname, '..')

test('hasPrebuiltDist detects complete dist bundles and rejects empty directories', () => {
  assert.equal(hasPrebuiltDist(DIST_DIR), true)
  const emptyDir = mkdtempSync(join(tmpdir(), 'agy-empty-dist-'))
  try {
    assert.equal(hasPrebuiltDist(emptyDir), false)
  } finally {
    rmSync(emptyDir, { recursive: true, force: true })
  }
})

test('installLocal deploys plugin manifest, prebuilt dist, assets, and skill into targetDir', async () => {
  const stageRoot = mkdtempSync(join(tmpdir(), 'agy-install-local-'))
  const targetDir = join(stageRoot, 'plugins', 'agy-skins')
  try {
    const res = await installLocal({ targetDir, noLaunch: true, skipShortcutFix: true })
    assert.equal(res.version, '2.2.3')
    assert.equal(res.targetDir, targetDir)
    for (const rel of [
      'plugin.json',
      'assets/logo.svg',
      'skills/agy-skins/SKILL.md',
      'sidecars/wallpaper_engine/dist/runtime.js',
      'sidecars/wallpaper_engine/dist/panel.js',
      'sidecars/wallpaper_engine/dist/panel.css'
    ]) {
      assert.ok(existsSync(join(targetDir, rel)), `Missing deployed file: ${rel}`)
    }
    const deployedManifest = JSON.parse(readFileSync(join(targetDir, 'plugin.json'), 'utf8'))
    assert.equal(deployedManifest.version, '2.2.3')
  } finally {
    rmSync(stageRoot, { recursive: true, force: true })
  }
})

test('fresh clone without node_modules installs cleanly with prebuilt dist and uninstalls cleanly', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'agy-zero-dep-'))
  const repoCopy = join(scratch, 'repo')
  const pluginsDir = join(scratch, 'plugins')
  const dataDir = join(scratch, 'data')
  mkdirSync(repoCopy, { recursive: true })
  mkdirSync(pluginsDir, { recursive: true })

  try {
    for (const rel of [
      'plugin.json',
      'package.json',
      'LICENSE',
      'LICENSING.md',
      'THIRD-PARTY-NOTICES.md',
      'README.md',
      'README.zh.md',
      'assets',
      'skills',
      'scripts',
      'src/shared',
      'sidecars/wallpaper_engine',
      'third_party'
    ]) {
      const src = join(ROOT, rel)
      const dst = join(repoCopy, rel)
      mkdirSync(join(dst, '..'), { recursive: true })
      cpSync(src, dst, { recursive: true })
    }
    assert.equal(existsSync(join(repoCopy, 'node_modules')), false)

    const env = { ...process.env, AGY_PLUGINS_DIR: pluginsDir, AGY_SKINS_DATA_DIR: dataDir }
    const installRes = spawnSync(process.execPath, ['scripts/install.mjs', '--no-launch', '--no-shortcut-fix'], {
      cwd: repoCopy,
      env,
      encoding: 'utf8'
    })
    assert.equal(installRes.status, 0, installRes.stderr || installRes.stdout)
    assert.match(installRes.stdout, /using prebuilt dist bundles/)
    assert.match(installRes.stdout, /installed v2\.2\.3/)
    assert.match(installRes.stdout, /\[Wallpaper\]\(customization:\/\/agy-skins\)/)

    const deployedPlugin = join(pluginsDir, 'agy-skins')
    assert.ok(existsSync(join(deployedPlugin, 'plugin.json')))
    assert.ok(existsSync(join(deployedPlugin, 'sidecars', 'wallpaper_engine', 'dist', 'runtime.js')))

    const uninstallRes = spawnSync(process.execPath, ['scripts/uninstall.mjs'], {
      cwd: repoCopy,
      env,
      encoding: 'utf8'
    })
    assert.equal(uninstallRes.status, 0, uninstallRes.stderr || uninstallRes.stdout)
    assert.equal(existsSync(deployedPlugin), false)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})
