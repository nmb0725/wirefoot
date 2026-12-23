# WireFoot

**Author: NMB**

**WireFoot** is a driverless, install-free, cross-platform configuration and testing tool for the **KMS4-WF series wireless foot switches** (USB receiver `VID 0x24AE / PID 0x2013`). It replaces the vendor's Windows-only `.exe` utilities with a single static web page that runs on **macOS and Windows** through the browser's **WebHID API** — no drivers, no installation, no build step, zero third-party dependencies.

**English** | [简体中文](README.zh-CN.md)

| Main UI — 12 switches, keyboard/mouse/multimedia mapping | Pairing & signal test |
| :---: | :---: |
| ![Main UI](docs/screenshots/main-ui.png) | ![Pairing & test](docs/screenshots/pairing-test.png) |

---

## Why WireFoot?

The official tools for this device are two Windows-only WinForms applications with known issues:

- The import/export config buttons are **unimplemented** (dead code);
- The absolute-mouse wheel direction dropdown is **bound to the wrong values** (always "up");
- All writes hardcode `ReportId = 4`, a report ID that **does not exist** in the device descriptor (works only via the Windows 8+ HID stack quirk).

WireFoot re-implements the full protocol in plain JavaScript on top of WebHID, fixes those bugs, and works on macOS without any driver — the vendor interface (`UsagePage 0xFF00 / Usage 0x0001`) is never claimed by the macOS kernel.

## Features

1. **Keyboard**: full 108-key + 8-modifier visual layout (incl. F13–F24), up to 6-key combinations, physical-keyboard recording.
2. **Relative mouse**: left/right/middle buttons, X/Y movement (`-127..127`), wheel up/down.
3. **Multimedia & system keys**: power (shutdown/sleep/wake) and 3 groups of consumer media keys (audio, browser, apps).
4. **Absolute mouse**: reads the current screen resolution, normalizes to the `0..4095` protocol space with live preview (wheel-direction bug fixed).
5. **LED control**: off / on / blink-on-action.
6. **Pairing & testing**:
   - live RSSI (`dBm` + signal bars) and battery voltage;
   - pairing mode with 3 transmitter slots (`0/1/2`) showing 6-byte hex IDs;
   - factory reset behind a double-confirmation dialog (firmware-upgrade mode is disabled to prevent accidental bricking).
7. **Local profiles & packet monitor**:
   - 12 switch profiles auto-saved to `localStorage` (the hardware is write-only and cannot report saved configs back);
   - export/import JSON and one-click batch write of all configured switches;
   - raw HID packet monitor (TX/RX) at the bottom of the page.

## Hardware overview

- **USB receiver** (`Knight22 / USB DEVICE`): a 4-interface composite HID device
  - `MI_00`: standard USB keyboard (plug-and-play on macOS/Windows);
  - `MI_01`: system power control + consumer media control;
  - `MI_02`: relative mouse (ReportID `1`) + absolute mouse (ReportID `2`);
  - `MI_03`: **vendor config/test channel** (`UsagePage 0xFF00 / Usage 0x0001`, ReportID `0x00`, 64-byte input/output payloads).
- **Pairing**: the receiver supports up to **3 transmitters** (slots `0/1/2`); the config UI provides **12 configurable switches**.

## Quick start

> WebHID requires **Google Chrome** or **Microsoft Edge** and a secure context (`http://127.0.0.1`, `localhost`, or HTTPS). Do **not** open `web/index.html` directly via `file://`.

### macOS
1. First run only: `chmod +x start-mac.command`
2. Double-click `start-mac.command` (or run `./start-mac.command`).
3. Open `http://127.0.0.1:8765/`, click **连接接收器 / Connect receiver**, and pick `USB DEVICE`.

### Windows
1. Double-click `start-win.bat`.
2. In the Chrome/Edge window that opens, click **连接接收器 / Connect receiver** and pick `USB DEVICE`.

## Documentation

- [docs/PROTOCOL.md](docs/PROTOCOL.md) — reverse-engineered USB HID descriptors and the 64-byte wire protocol.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — code architecture, data schemas, validation flow, and native-app migration guide.

## Development

```bash
node --check web/protocol.js
node --check web/app.js
node tests/protocol.test.mjs
```

## Notes

- **Original vendor executables are not bundled** in this repository (copyright). They are kept locally for protocol reference only; the reverse-engineering results are documented in [docs/PROTOCOL.md](docs/PROTOCOL.md).
- The device protocol is **write-only**: saved key configs cannot be read back, which is why WireFoot keeps profiles in the browser and offers JSON import/export.
- This project is **not affiliated with the device vendor**; all product names belong to their respective owners.

## License

[MIT](LICENSE)