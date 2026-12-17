# Desktop Smoke Suite

Drives the real Tauri desktop application over WebDriver (`tauri-driver` + `selenium-webdriver`) on Linux. The suite boots the app against a temporary SQLite database via `OXY_DB_PATH`, creates a project and a task, starts and stops the timer, then verifies the stored time log.

## Prerequisites (Linux)

- Tauri Linux build dependencies (`libgtk-3-dev`, `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`).
- WebKitGTK WebDriver: `webkit2gtk-driver` package (`WebKitWebDriver` on `PATH`).
- `tauri-driver`: `cargo install tauri-driver --version 2.2.0 --locked`.
- Headless display and D-Bus: `xvfb`, `xauth`, `dbus-x11`, and Mesa software rendering (`libgl1-mesa-dri`, `libegl1`, `libgles2`) (optional on a desktop session with a display and session bus).

## Run

```bash
bun x tauri build --debug --no-bundle
xvfb-run --auto-servernum --server-args="-screen 0 1280x1024x24" \
  dbus-run-session -- bun run test:desktop
```

Without `xvfb-run` and `dbus-run-session`, run `bun run test:desktop` from a session with a display and D-Bus session bus.

Environment overrides:

- `TIMELOG_APP_BINARY`: path to the built Tauri binary (defaults to `src-tauri/target/debug/timelog`).
- `TAURI_DRIVER_PATH`: path to `tauri-driver` (defaults to `tauri-driver` on `PATH`).
- `TAURI_DRIVER_PORT`: WebDriver port (defaults to `4444`).

Logs, `tauri-driver.log`, a failure screenshot and copies of the temporary database (`oxytime.db`, plus `oxytime.db-wal` and `oxytime.db-shm` when present) are written to `test-results/desktop-smoke/`.
