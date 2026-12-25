# Installing & Running `agy-skins` (v2.3.0)

> Prerequisite: **[Node.js 22+](https://nodejs.org)**. `agy-skins` never modifies Antigravity's application binaries.

---

## 1. Option 1: One-Sentence Prompt for Your Antigravity Agent (Recommended)

Copy and paste this single sentence directly into **Antigravity** chat:

```text
Please install https://github.com/CaptainMusX/agy-skins
```

Then:
1. Click the **`Wallpaper`** link returned by the agent to toggle **Customizations → Plugins → Wallpaper** **ON**.
2. If `cdp-port: inactive` or `--remote-debugging-port=0` was newly added to your shortcut, restart Antigravity once from that shortcut so UI beautification auto-loads on every startup.

> **For AI Agents**: Follow [`AGENTS.md`](../AGENTS.md) — clone/extract into a temp directory, run `node scripts/install.mjs --no-launch` (zero `npm install` needed thanks to prebuilt `dist/` bundles), remove the temp directory, and reply with `[Wallpaper](customization://agy-skins)`.

---

## 2. Option 2: Simple 3-Step Manual Install

1. **Get the repository**:
   ```bash
   git clone https://github.com/CaptainMusX/agy-skins.git
   cd agy-skins
   ```
   *(Or click `Code → Download ZIP` on GitHub and extract it.)*
2. **Stage the plugin** *(prebuilt `sidecars/wallpaper_engine/dist/` bundles are included — no `npm install` needed unless passing `--rebuild`)*:
   - **Windows**: Double-click **`install.bat`** (or run `node scripts/install.mjs --no-launch`). This stages into `%USERPROFILE%\.gemini\config\plugins\agy-skins` and automatically checks/adds `--remote-debugging-port=0` to Antigravity `.lnk` shortcuts.
   - **macOS / Linux**: Run `./install.sh` (or `node scripts/install.mjs --no-launch`), staging into `~/.gemini/config/plugins/agy-skins`.
3. **Enable in Antigravity**:
   - Open **`Customizations → Plugins`** and switch **`Wallpaper`** **ON**.
   - Restart Antigravity once via its shortcut (on macOS/Linux, ensure `--remote-debugging-port=0` is passed on launch). From then on, the built-in `wallpaper_engine` sidecar (`restart_policy: "always"`) starts automatically alongside Antigravity.

Pass `--rebuild` after `npm install` to rebuild bundles from source, `--no-launch` to stage only, or `--no-shortcut-fix` to skip shortcut inspection. Personal settings (`config.json`), HMAC secrets, and uploads live in `~/.gemini/config/agy-skins/` and are preserved across upgrades (`update.bat` / `./update.sh`).

---

## 3. Opening **Wallpaper Engine**

1. **Antigravity Settings**: Open **Settings → Wallpaper** (or **壁纸** in Chinese UI — includes a matched 16×16 sidebar icon and automatically follows Antigravity's active UI language).
2. **Global Modal Shortcut**: Press **`Alt+Shift+W`** anywhere inside the Antigravity window for the frosted Studio dialog.
3. **Antigravity Aux Sidecar Pane**: Open **Wallpaper Engine** in Antigravity's plugin sidebar.
4. **Auto Update Checks**: Every 12 hours on startup, `agy-skins` checks GitHub for new versions and shows a sidebar `New` badge + bottom-right Liquid Glass callout with one-click hot install (also available under **About**).

*(Tip: Hold **`Shift + Right-Click`** anywhere to temporarily bypass the Liquid Glass context menu.)*

---

## 4. Enabling CDP When Missing (`DevToolsActivePort` not found)

If Antigravity was started without `--remote-debugging-port=0`:

- Open **Wallpaper Engine → System (系统)** → **Antigravity Integration & CDP Health**.
- Click **Add `--remote-debugging-port=0` to Windows shortcuts**, then restart Antigravity normally.
- On macOS/Linux, launch Antigravity with `--remote-debugging-port=0`.

---

## 5. Uninstalling

```bash
npm run uninstall:agy
```

Add `--purge-data` to also remove `~/.gemini/config/agy-skins` (`config.json`, `uploads`, `we_cache.json`).
