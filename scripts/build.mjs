import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(__dirname, '..')
export const DIST_DIR = join(ROOT, 'sidecars', 'wallpaper_engine', 'dist')
export const DIST_FILES = ['runtime.js', 'panel.js', 'panel.css']
export const LICENSE_BANNER = '/*! SPDX-License-Identifier: MIT | agy-skins Copyright (c) 2026 CaptainMusX | Adapted from elysia395/dsh-wallpaper-engine, Copyright (c) 2026 elysia395 (MIT) */'

export function hasPrebuiltDist(distDir = DIST_DIR) {
  return DIST_FILES.every(name => {
    const filePath = join(distDir, name)
    if (!existsSync(filePath)) return false
    try {
      return statSync(filePath).size > 0
    } catch {
      return false
    }
  })
}

export async function buildAll() {
  let esbuild
  try {
    esbuild = await import('esbuild')
  } catch (err) {
    throw new Error(`esbuild is not installed; run "npm install" to rebuild from source (${err?.message || err})`)
  }

  mkdirSync(DIST_DIR, { recursive: true })

  await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'engine', 'runtime-entry.js')],
    outfile: join(DIST_DIR, 'runtime.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome120'],
    charset: 'utf8',
    minifySyntax: true,
    minifyWhitespace: true,
    legalComments: 'inline',
    banner: { js: LICENSE_BANNER },
    logLevel: 'silent'
  })

  await esbuild.build({
    entryPoints: [join(ROOT, 'src', 'ui', 'panel.js')],
    outfile: join(DIST_DIR, 'panel.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['chrome120'],
    charset: 'utf8',
    minifySyntax: true,
    minifyWhitespace: true,
    legalComments: 'inline',
    banner: { js: LICENSE_BANNER },
    logLevel: 'silent'
  })

  const cssSrc = join(ROOT, 'src', 'ui', 'panel.css')
  const cssDst = join(DIST_DIR, 'panel.css')
  writeFileSync(cssDst, `${LICENSE_BANNER}\n${readFileSync(cssSrc, 'utf8')}`, 'utf8')

  // Verify outputs are non-empty
  for (const name of DIST_FILES) {
    const content = readFileSync(join(DIST_DIR, name), 'utf8')
    if (!content.trim()) throw new Error(`Build produced empty asset: ${name}`)
  }
  return { distDir: DIST_DIR }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  buildAll()
    .then(res => console.log(`[agy-skins] built bundles -> ${res.distDir}`))
    .catch(err => {
      console.error('[agy-skins] build failed:', err)
      process.exit(1)
    })
}
