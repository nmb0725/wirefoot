# KMS4-WF WebHID 软件架构与二次开发指南

本项目采用零构建、零第三方依赖的纯静态前端架构，便于直接通过本地 HTTP 服务在 macOS 和 Windows 上运行，也便于后续向原生桌面端迁移。

---

## 1. 模块职责

```text
web/index.html (UI 结构与样式)
  ├── web/protocol.js  (纯协议编解码与键位常量，无 DOM 依赖)
  └── web/app.js       (WebHID 生命周期、UI 状态、录制、本地存储与日志)

tests/protocol.test.mjs
  └── 直接 require('../web/protocol.js') 校验全部报文与解析逻辑
```

### `web/protocol.js`
- UMD 封装：浏览器环境下挂载到 `window.KMS4Protocol`，Node.js 下通过 `module.exports` 导出。
- 零 DOM / 零浏览器 API 依赖，可直接复用到 Node.js CLI、Electron 或单元测试中。
- 导出内容：
  - 硬件与过滤常量：`VID`, `PID`, `USAGE_PAGE`, `USAGE`, `REPORT_ID` (`0`), `REPORT_LEN` (`64`), `CMD`, `SYSTEM_OP`, `LED_MODES`, `MODES`。
  - 键位与按键映射：`MODIFIER_KEYS`, `KEYBOARD_ROWS`, `KEYBOARD_KEYS`（共 108 个普通键 + 8 个修饰键）, `KEY_LABEL_MAP`, `BROWSER_CODE_TO_HID`, `SYSTEM_KEYS`, `MEDIA_KEYS`, `MOUSE_BUTTONS`。
  - 编码器：`buildKeyboardPacket`, `buildRelativeMousePacket`, `buildMultimediaPacket`, `buildAbsoluteMousePacket`, `buildLedPacket`, `buildSystemPacket`, `buildPacketFromProfile`。
  - 解码与工具：`parseInputReport`（兼容非零 `byteOffset` 的 `DataView` / `Uint8Array` / `ArrayBuffer`）、`encodeInt8`, `normalizeAbsCoord`, `formatHex`, `summarizeProfile`。

### `web/app.js`
- **WebHID 生命周期**：安全上下文检测、`requestDevice` 过滤匹配（`VID/PID/UsagePage/Usage`）、`getDevices()` 自动重连、`connect` / `disconnect` 热插拔监听、`inputreport` 事件分发。
- **状态管理**：维护当前选中的开关（`1..12`）、共享触发模式与延时、各标签页草稿、LED 模式及 `profiles` 映射。
- **物理按键录制**：使用捕获阶段 `keydown` 监听并阻止浏览器默认快捷键，通过 `BROWSER_CODE_TO_HID` 将 `KeyboardEvent.code` 转为 USB HID Usage ID 或修饰键掩码。
- **防误触与可观测性**：恢复出厂设置通过二次确认弹窗触发，固件升级模式（`0x56 0x01`）已在 UI 与 `protocol.js` 双重禁用；底部报文监视器保留最近 200 条 `TX ->` / `RX <-` 十六进制记录与解析摘要。

### `web/index.html`
- 单页响应式布局（左侧 12 开关网格 + 模式/延时 + 配置方案，右侧 6 标签页，底部可折叠报文监视器）。
- 全部样式内联，无外部 CDN 或字体请求，可完全离线运行。

### `tests/protocol.test.mjs`
- 使用 Node.js 内置 `node:assert/strict` 逐字节校验所有发包（含边界与异常）和 `0xB1` / `0xB2` / 未知报文解析。

---

## 2. 本地存储与 JSON 导入/导出 Schema

因为接收器不支持读回已写入配置，页面自动将状态保存至浏览器 `localStorage`：
- **Storage Key**：`kms4_wf_profiles_v1`
- **导出 JSON 格式**：

```json
{
  "schema": "kms4-wf-profiles-v1",
  "exportedAt": "2026-12-22T15:50:00.000Z",
  "ledMode": 2,
  "profiles": {
    "1": {
      "kind": "keyboard",
      "modifierMask": 8,
      "keyCodes": [6],
      "mode": 1,
      "delay10ms": 0
    },
    "2": {
      "kind": "relative_mouse",
      "buttonMask": 1,
      "dx": 0,
      "dy": 0,
      "wheel": -3,
      "mode": 1,
      "delay10ms": 0
    },
    "3": {
      "kind": "multimedia",
      "subType": 2,
      "byte1": 8,
      "byte2": 0,
      "byte3": 0,
      "mode": 1,
      "delay10ms": 0
    },
    "4": {
      "kind": "absolute_mouse",
      "buttonMask": 1,
      "screenW": 1920,
      "screenH": 1080,
      "targetX": 960,
      "targetY": 540,
      "wheel": 0,
      "mode": 1,
      "delay10ms": 0
    }
  }
}
```

- `profiles` 的键为开关编号字符串 `"1" ~ "12"`。
- 批量写入时按开关编号升序发送，每包间隔 `80ms`。

---

## 3. 校验与测试流程

1. **语法检查与单元测试**：
   ```bash
   node --check web/protocol.js
   node --check web/app.js
   node tests/protocol.test.mjs
   ```
2. **脚本换行校验（macOS）**：确保 `start-mac.command` 保持纯 LF（`\n`）换行，避免 macOS `/bin/bash` 执行报 `\r` 错误。
3. **实机非破坏性通信验证**：仅发送 `ReportID=0x00` + `57 AB 56 04`（信号电压测试）验证通道可用性，切勿在自动化验证中发送 `0x56 0x01`（固件升级）、`0x56 0x02`（恢复出厂）或 `0x56 0x03`（配对）。

---

## 4. 向原生 App 迁移的建议

若后续需要打包为独立桌面软件：
- **SwiftUI + IOKit（macOS 原生）**：使用 `IOHIDManagerCreate` 按 `kIOHIDVendorIDKey=0x24AE`、`kIOHIDProductIDKey=0x2013`、`kIOHIDDeviceUsagePageKey=0xFF00`、`kIOHIDDeviceUsageKey=0x0001` 匹配，调用 `IOHIDDeviceSetReport(..., kIOHIDReportTypeOutput, 0, bytes64, 64)`。
- **Python + `hidapi`（跨平台 CLI / GUI）**：用 `hid.enumerate(0x24AE, 0x2013)` 筛出 `usage_page == 0xFF00 and usage == 0x0001`，写入 `bytes([0x00]) + packet64`。
- **Tauri / Electron**：可直接复用 `web/` 下全部静态文件与 `web/protocol.js`；若改走 Rust/Node 原生 `hidapi`，同样保持 `ReportID = 0x00` 与 64 字节负载结构即可。
