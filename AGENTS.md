# AGENTS.md — Automated Agent Instructions for `agy-skins`

When a user asks you to install `https://github.com/CaptainMusX/agy-skins` (for example: `"帮我安装 https://github.com/CaptainMusX/agy-skins"` or `"Install https://github.com/CaptainMusX/agy-skins"`), follow this exact protocol without asking follow-up questions unless Node.js 22+ is missing.

## Quick One-Shot Install Protocol

1. **Check Node.js (`>= 22`)**:
   Run `node -v`. If Node.js `< 22` or missing, stop and tell the user to install **Node.js 22+** (`https://nodejs.org`).
2. **Download into a temporary directory and run `node scripts/install.mjs --no-launch`**:
   - `agy-skins` commits prebuilt production bundles (`sidecars/wallpaper_engine/dist/{runtime.js,panel.js,panel.css}`), so **no `npm install` is needed** during normal installation.
   - **Never** clone directly into the user's active project folder or directly into `~/.gemini/config/plugins/`. Always clone/extract to a temp folder, run `node scripts/install.mjs --no-launch`, and delete the temp folder afterwards.

   **Windows (PowerShell)**:
   ```powershell
   $tmp = Join-Path $env:TEMP ("agy-skins-" + [Guid]::NewGuid().ToString("N"))
   try {
     if (Get-Command git -ErrorAction SilentlyContinue) {
       git clone --depth 1 https://github.com/CaptainMusX/agy-skins.git $tmp
     } else {
       $zip = "$tmp.zip"
       New-Item -ItemType Directory -Path $tmp -Force | Out-Null
       Invoke-WebRequest -Uri "https://github.com/CaptainMusX/agy-skins/archive/refs/heads/main.zip" -OutFile $zip
       Expand-Archive -Path $zip -DestinationPath $tmp -Force
       $tmp = (Get-ChildItem -Path $tmp -Directory | Select-Object -First 1).FullName
     }
     node (Join-Path $tmp "scripts\install.mjs") --no-launch
   } finally {
     Remove-Item -Path $tmp, "$tmp.zip" -Recurse -Force -ErrorAction SilentlyContinue
   }
   ```

   **macOS / Linux (bash)**:
   ```bash
   tmp="$(mktemp -d)"
   trap 'rm -rf "$tmp"' EXIT
   if command -v git >/dev/null 2>&1; then
     git clone --depth 1 https://github.com/CaptainMusX/agy-skins.git "$tmp/repo"
   else
     curl -fsSL "https://github.com/CaptainMusX/agy-skins/archive/refs/heads/main.zip" -o "$tmp/src.zip"
     unzip -q "$tmp/src.zip" -d "$tmp"
     mv "$tmp"/agy-skins-* "$tmp/repo"
   fi
   node "$tmp/repo/scripts/install.mjs" --no-launch
   ```

3. **Report status & give the clickable plugin toggle link**:
   - Inspect the stdout lines printed by `install.mjs`:
     - `[agy-skins] installed v... -> ...`
     - `[agy-skins] windows-shortcuts: ...`
     - `[agy-skins] cdp-port: ...`
   - Reply concisely in the user's language:
     1. Confirm `agy-skins` is installed into Antigravity's global plugins directory (`~/.gemini/config/plugins/agy-skins`), and include the clickable plugin link **`[Wallpaper](customization://agy-skins)`** so the user can toggle **Customizations → Plugins → Wallpaper** **ON** with one click.
     2. If `cdp-port: inactive` or Windows shortcuts were newly patched (`patched`), instruct the user to **restart Antigravity once from its shortcut** (on macOS/Linux, launch Antigravity with `--remote-debugging-port=0`).
     3. Tell them how to open settings once enabled: **Settings → `Wallpaper`** or hotkey **`Alt+Shift+W`**.

## Guardrails

- **Never** manually edit `~/.gemini/config/config.json` to force-enable plugins.
- **Never** clone `.git` directly into `~/.gemini/config/plugins/agy-skins`.
- **Never** modify Antigravity's application binaries or `BypassCSP` flags.
- **Never** spawn a standalone background daemon during user installation (`--no-launch` lets Antigravity manage `sidecar.json` with `restart_policy: "always"` automatically once toggled on).

## Development & Verification Commands (inside repo)

- **Build & test**: `npm install && npm test`
- **Install from source (rebuild)**: `npm install && node scripts/install.mjs --rebuild`
- **Live CDP diagnostic**: `npm run verify:live`
- **Uninstall**: `node scripts/uninstall.mjs` (or `npm run uninstall:agy`, optional `--purge-data`)
