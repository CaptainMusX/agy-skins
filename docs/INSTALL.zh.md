# `agy-skins` v2.3.0 安装与使用指南

> 前置环境：安装 **[Node.js 22+](https://nodejs.org)**（安装时不修改 Antigravity 主程序任何二进制文件）。

---

## 1. 一句话丢给 Antigravity Agent 自动安装（推荐）

只需复制下方这一句发送给正在使用的 **Antigravity Agent**：

```text
帮我安装 https://github.com/CaptainMusX/agy-skins
```

完成后的最后一步：
1. 点击 Agent 回复的 **`Wallpaper`** 链接，在 **Customizations → Plugins** 里打开开关；
2. 若输出提示 `cdp-port: inactive` 或快捷方式刚补齐 `--remote-debugging-port=0`，重启一次 Antigravity 即可永久自动随启动美化。

> **Agent 开发者/执行指引**：按仓库根目录 [`AGENTS.md`](../AGENTS.md) 执行——克隆或下载解压到临时目录后直接运行 `node scripts/install.mjs --no-launch`（预构建产物已提交，无需 `npm install`），删除临时目录并回复 `[Wallpaper](customization://agy-skins)`。

---

## 2. 手动 3 步极简安装

### 第 1 步：下载源码
```bash
git clone https://github.com/CaptainMusX/agy-skins.git
cd agy-skins
```
*(也可以直接点 GitHub 仓库绿色按钮 `Code → Download ZIP` 下载压缩包并解压)*

### 第 2 步：运行安装脚本（预构建产物已就绪，通常无需 `npm install`）
- **Windows**：直接双击根目录的 **`install.bat`**；或在终端运行 `node scripts/install.mjs --no-launch`，脚本会自动部署到 `%USERPROFILE%\.gemini\config\plugins\agy-skins`，并检查桌面/开始菜单/任务栏中的 Antigravity 快捷方式，缺少 `--remote-debugging-port=0` 时自动补齐。如修改过源码，可先 `npm install` 再附加 `--rebuild`。
- **macOS / Linux**：终端运行 `./install.sh`（或 `node scripts/install.mjs --no-launch`），部署目标为 `~/.gemini/config/plugins/agy-skins`。

### 第 3 步：启用插件并生效
1. 在 Antigravity 左侧点击 **`Customizations → Plugins`**，找到 **`Wallpaper`** 开启插件开关；
2. 如果你此前不是通过带 `--remote-debugging-port=0` 的快捷方式启动的，**重启一次 Antigravity**（macOS / Linux 需在启动命令中带上 `--remote-debugging-port=0`）；
3. 之后每次打开 Antigravity，原生 `wallpaper_engine` Sidecar（`restart_policy: "always"`）都会随主程序自动启用壁纸、液态玻璃与右键菜单美化，无需单独常驻脚本。

> [!TIP]
> 所有个人配置（`config.json`）、HMAC 密钥（`we-media.key`）及本地导入素材均保存在 `~/.gemini/config/agy-skins/`，日后运行 `update.bat` / `update.sh` 升级覆盖不会丢失已有壁纸与配色设置。

---

## 3. 打开壁纸引擎控制面板的方式

1. **Antigravity 原生 Settings（推荐）**：打开设置对话框，点击左侧带原生风格 16×16 图标的 **`壁纸`**（英文界面显示 **`Wallpaper`**）入口，右侧原生 DOM 直接展开 `we-picker` 控制界面，自动跟随 Antigravity 中/英文界面语言实时切换。
2. **全局快捷悬浮窗**：在 Antigravity 主窗口任意处按 **`Alt+Shift+W`**，弹出整块 iOS 磨砂工作台窗口。
3. **插件侧边栏（Aux Pane）**：在 Antigravity 插件栏直接打开 **`Wallpaper Engine`**。
4. **自动检测与一键更新**：插件启动后每 12 小时自动检查 GitHub 新版本；有新版时会在设置侧栏展示 **`新版`** 徽章并在右下角弹出液态玻璃提醒浮窗，支持查看更新说明与一键热安装重载（也可在 **关于** 分页手动检查或关闭提醒）。

*(小技巧：任何位置按住 **`Shift + 右键`** 可临时呼出原生系统菜单。)*

---

## 4. 若提示未检测到 `DevToolsActivePort`

如果 Antigravity 未携带调试端口启动：
1. 进入 **Settings → `Wallpaper` → 系统** 分页中的 **Antigravity 原生集成与连接诊断**。
2. 点击 **为 Windows 快捷方式一键添加调试参数**（或运行 `npm run verify:live` 检查状态）。
3. 下次从快捷方式重启 Antigravity 即可自动注入生效。

---

## 5. 卸载

- **Windows**：双击 `uninstall.bat` 或终端运行 `npm run uninstall:agy`；
- **macOS / Linux**：运行 `./uninstall.sh` 或 `npm run uninstall:agy`。

如需同时清除 `~/.gemini/config/agy-skins` 中的个人配置和已导入图片/视频，可附加 `--purge-data`。
