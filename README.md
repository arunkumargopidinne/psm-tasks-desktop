# PSM Tasks for Windows (desktop app)

A Windows app (installer `.exe`) that opens your team's PSM Tasks server in its own window, with a Start-menu and
desktop shortcut, a tray icon, and Windows notifications for reminders and interview alerts.

- **App changes** (pages, features) come from the server: everyone sees them as soon as you deploy there. No new `.exe`.
- **Desktop app changes** (this folder) are published as a GitHub Release; installed apps download and install them by themselves.

## One-time setup

1. Create a free GitHub account (github.com) if you do not have one.
2. Create a new **public** repository named `psm-tasks-desktop` (New repository → Public → Create).
   It must be public so the installed apps can download updates without a password. This folder has no secrets.
3. `package.json` → `build.publish.owner` is the GitHub account that hosts the releases (arunkumargopidinne).
4. In `app-config.json`, set `"serverUrl"` to your server's https address (e.g. `https://psm-pc.tail1234.ts.net`),
   so people do not have to type it. (If left empty, the app asks for it on first start.)
5. Upload this folder to the repository. From this folder in a terminal:
   ```
   git init
   git add .
   git commit -m "PSM Tasks desktop app"
   git branch -M main
   git remote add origin https://github.com/arunkumargopidinne/psm-tasks-desktop.git
   git push -u origin main
   ```
   (Git asks you to sign in to GitHub in the browser the first time.)

## Publish a version (first release and every update)

1. In `package.json`, raise `"version"` (1.0.0 → 1.0.1 ...). Commit and push.
2. Tag it and push the tag:
   ```
   git tag v1.0.1
   git push origin v1.0.1
   ```
3. GitHub builds the installer by itself (repository → **Actions**, about 5 minutes) and publishes it under **Releases**.
4. Installed apps find it within 4 hours (or right away via tray icon → *Check for updates*), download it, and ask to restart.

## Share with the team

Send the download page: `https://github.com/arunkumargopidinne/psm-tasks-desktop/releases/latest`
→ download `PSM-Tasks-Setup-x.y.z.exe` → double-click. It installs in a few seconds (no admin rights needed),
puts **PSM Tasks** on the desktop and Start menu, and opens.

The installer is not code-signed (a certificate costs money), so Windows may show **"Windows protected your PC"**
the first time: click **More info → Run anyway**. Updates after that install without the warning.

## Build locally (optional)

```
npm install
node node_modules/electron/install.js        (only if Electron did not download)
npm run dist                                  → dist\PSM-Tasks-Setup-<version>.exe
```

## Using the app

- Closing the window keeps it in the **tray** (bottom-right, near the clock) so reminders keep ringing.
  Right-click the tray icon: Open, Reload, Change server address, Check for updates, Quit.
- Links to Notion, Google Docs and WhatsApp open in the normal browser.

## Mac

Each release also has `PSM-Tasks-<version>-mac.dmg` (one file for Intel and Apple-chip Macs).

1. Download the `.dmg`, open it, drag **PSM Tasks** into **Applications**.
2. First start: right-click the app → **Open** → **Open**. On newer macOS, if it is blocked:
   System Settings → **Privacy & Security** → scroll down → **Open Anyway**.
3. If macOS says the app "is damaged", run once in Terminal: `xattr -cr "/Applications/PSM Tasks.app"`, then open it again.

The Mac app is not signed with a paid Apple Developer ID, so it does not update itself: everything inside it
(pages, features) still updates from the server, and a new window version is installed by downloading the new `.dmg`.
Alternative without any warnings: open the server address in **Safari → File → Add to Dock** (macOS 14+), or Chrome → Install.
