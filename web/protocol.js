(function (global) {
  'use strict';

  const VID = 0x24AE;
  const PID = 0x2013;
  const USAGE_PAGE = 0xFF00;
  const USAGE = 0x0001;
  const REPORT_ID = 0; // MI_03 descriptor has no numbered Report ID (65 bytes incl. leading 0x00)
  const REPORT_LEN = 64;

  const HEADER_OUT = [0x57, 0xAB];
  const HEADER_IN = [0x57, 0xCD];

  const CMD = Object.freeze({
    KEYBOARD: 0x01,
    RELATIVE_MOUSE: 0x02,
    MULTIMEDIA: 0x03,
    ABSOLUTE_MOUSE: 0x04,
    LED: 0x55,
    SYSTEM: 0x56,
  });

  const SYSTEM_OP = Object.freeze({
    FIRMWARE_UPGRADE: 0x01,
    FACTORY_RESET: 0x02,
    PAIRING: 0x03,
    SIGNAL_VOLTAGE_TEST: 0x04,
  });

  const LED_MODES = Object.freeze([
    { value: 0, label: '常灭', desc: '接收器指示灯保持熄灭' },
    { value: 1, label: '常亮', desc: '接收器指示灯保持常亮' },
    { value: 2, label: '动作亮', desc: '收到无线按键信号时闪烁亮起' },
  ]);

  const MODES = Object.freeze([
    {
      value: 1,
      label: '单点',
      desc: '开关按下时按下设定按键，然后延时设定时间再松开；延时期间开关断开会立即松开，持续按下无效。',
    },
    {
      value: 2,
      label: '长按',
      desc: '开关按下时先延时设定时间，然后按下设定按键，等待开关断开再松开；延时期间断开会立即按下-松开。',
    },
    {
      value: 3,
      label: '连点',
      desc: '开关按下时在“按下-松开”之间循环，直到开关断开；连点模式下设定延时无效。',
    },
    {
      value: 4,
      label: '自动',
      desc: '开关按下时在“按下-松开-延时设定时间”之间循环，直到开关断开。',
    },
  ]);

  const MOUSE_BUTTONS = Object.freeze([
    { bit: 1, label: '左键' },
    { bit: 2, label: '右键' },
    { bit: 4, label: '中键' },
  ]);

  const MODIFIER_KEYS = Object.freeze([
    { bit: 0x01, label: '左Ctrl', macLabel: '⌃', short: 'LCtrl', code: 'ControlLeft' },
    { bit: 0x02, label: '左Shift', macLabel: '⇧', short: 'LShift', code: 'ShiftLeft' },
    { bit: 0x04, label: '左Alt', macLabel: '⌥', short: 'LAlt', code: 'AltLeft' },
    { bit: 0x08, label: '左Win', macLabel: '⌘', short: 'LWin', code: 'MetaLeft' },
    { bit: 0x10, label: '右Ctrl', macLabel: '⌃', short: 'RCtrl', code: 'ControlRight' },
    { bit: 0x20, label: '右Shift', macLabel: '⇧', short: 'RShift', code: 'ShiftRight' },
    { bit: 0x40, label: '右Alt', macLabel: '⌥', short: 'RAlt', code: 'AltRight' },
    { bit: 0x80, label: '右Win', macLabel: '⌘', short: 'RWin', code: 'MetaRight' },
  ]);

  // Complete 116-key map matching Knight20 MainFrm.KeyBoard_Panel (108 normal + 8 modifiers)
  // Layout grouped into visual rows for the UI keyboard renderer
  const KEYBOARD_ROWS = Object.freeze([
    {
      id: 'ext-fn',
      keys: [
        { usage: 104, label: 'F13' }, { usage: 105, label: 'F14' }, { usage: 106, label: 'F15' },
        { usage: 107, label: 'F16' }, { usage: 108, label: 'F17' }, { usage: 109, label: 'F18' },
        { usage: 110, label: 'F19' }, { usage: 111, label: 'F20' }, { usage: 112, label: 'F21' },
        { usage: 113, label: 'F22' }, { usage: 114, label: 'F23' }, { usage: 115, label: 'F24' },
      ],
    },
    {
      id: 'fn',
      keys: [
        { usage: 41, label: 'Esc', w: 1.1 },
        { gap: 0.4 },
        { usage: 58, label: 'F1' }, { usage: 59, label: 'F2' }, { usage: 60, label: 'F3' }, { usage: 61, label: 'F4' },
        { gap: 0.25 },
        { usage: 62, label: 'F5' }, { usage: 63, label: 'F6' }, { usage: 64, label: 'F7' }, { usage: 65, label: 'F8' },
        { gap: 0.25 },
        { usage: 66, label: 'F9' }, { usage: 67, label: 'F10' }, { usage: 68, label: 'F11' }, { usage: 69, label: 'F12' },
        { gap: 0.3 },
        { usage: 70, label: 'Prs', title: 'Print Screen' },
        { usage: 71, label: 'Scr', title: 'Scroll Lock' },
        { usage: 72, label: 'Pse', title: 'Pause / Break' },
      ],
    },
    {
      id: 'num',
      keys: [
        { usage: 53, label: '~', title: '` ~' },
        { usage: 30, label: '1' }, { usage: 31, label: '2' }, { usage: 32, label: '3' },
        { usage: 33, label: '4' }, { usage: 34, label: '5' }, { usage: 35, label: '6' },
        { usage: 36, label: '7' }, { usage: 37, label: '8' }, { usage: 38, label: '9' },
        { usage: 39, label: '0' }, { usage: 45, label: '-' }, { usage: 46, label: '+', title: '= +' },
        { usage: 42, label: '⌫', title: 'Backspace', w: 1.9 },
        { gap: 0.3 },
        { usage: 73, label: 'Ins', title: 'Insert' },
        { usage: 74, label: 'Hom', title: 'Home' },
        { usage: 75, label: 'PUP', title: 'Page Up' },
        { gap: 0.3 },
        { usage: 83, label: 'Num', title: 'Num Lock' },
        { usage: 84, label: '/', title: 'Num /' },
        { usage: 85, label: '*', title: 'Num *' },
        { usage: 86, label: '-', title: 'Num -' },
      ],
    },
    {
      id: 'qwer',
      keys: [
        { usage: 43, label: 'Tab', w: 1.45 },
        { usage: 20, label: 'Q' }, { usage: 26, label: 'W' }, { usage: 8, label: 'E' },
        { usage: 21, label: 'R' }, { usage: 23, label: 'T' }, { usage: 28, label: 'Y' },
        { usage: 24, label: 'U' }, { usage: 12, label: 'I' }, { usage: 18, label: 'O' },
        { usage: 19, label: 'P' }, { usage: 47, label: '{', title: '[ {' }, { usage: 48, label: '}', title: '] }' },
        { usage: 49, label: '\\', title: '\\ |', w: 1.45 },
        { gap: 0.3 },
        { usage: 76, label: 'Del', title: 'Delete' },
        { usage: 77, label: 'End', title: 'End' },
        { usage: 78, label: 'PDO', title: 'Page Down' },
        { gap: 0.3 },
        { usage: 95, label: '7', title: 'Num 7' },
        { usage: 96, label: '8', title: 'Num 8' },
        { usage: 97, label: '9', title: 'Num 9' },
        { usage: 87, label: '+', title: 'Num +' },
      ],
    },
    {
      id: 'asdf',
      keys: [
        { usage: 57, label: 'Caps', title: 'Caps Lock', w: 1.75 },
        { usage: 4, label: 'A' }, { usage: 22, label: 'S' }, { usage: 7, label: 'D' },
        { usage: 9, label: 'F' }, { usage: 10, label: 'G' }, { usage: 11, label: 'H' },
        { usage: 13, label: 'J' }, { usage: 14, label: 'K' }, { usage: 15, label: 'L' },
        { usage: 51, label: ';', title: '; :' }, { usage: 52, label: "'", title: "' \"" },
        { usage: 40, label: 'Enter', w: 2.15 },
        { gap: 3.6 },
        { usage: 92, label: '4', title: 'Num 4' },
        { usage: 93, label: '5', title: 'Num 5' },
        { usage: 94, label: '6', title: 'Num 6' },
        { gap: 1.0 },
      ],
    },
    {
      id: 'zxcv',
      keys: [
        { mod: 0x02, label: '左Shift', sub: '⇧', w: 2.2 },
        { usage: 29, label: 'Z' }, { usage: 27, label: 'X' }, { usage: 6, label: 'C' },
        { usage: 25, label: 'V' }, { usage: 5, label: 'B' }, { usage: 17, label: 'N' },
        { usage: 16, label: 'M' }, { usage: 54, label: ',', title: ', <' },
        { usage: 55, label: '.', title: '. >' }, { usage: 56, label: '/', title: '/ ?' },
        { mod: 0x20, label: '右Shift', sub: '⇧', w: 2.7 },
        { gap: 1.3 },
        { usage: 82, label: '↑', title: 'Up Arrow' },
        { gap: 1.3 },
        { usage: 89, label: '1', title: 'Num 1' },
        { usage: 90, label: '2', title: 'Num 2' },
        { usage: 91, label: '3', title: 'Num 3' },
        { usage: 88, label: 'Ent', title: 'Num Enter' },
      ],
    },
    {
      id: 'bottom',
      keys: [
        { mod: 0x01, label: '左Ctrl', sub: '⌃', w: 1.3 },
        { mod: 0x08, label: '左Win', sub: '⌘', w: 1.25 },
        { mod: 0x04, label: '左Alt', sub: '⌥', w: 1.25 },
        { usage: 44, label: '空格', title: 'Space', w: 6.0 },
        { mod: 0x40, label: '右Alt', sub: '⌥', w: 1.25 },
        { mod: 0x80, label: '右Win', sub: '⌘', w: 1.25 },
        { usage: 101, label: 'Menu', title: 'Application / Menu', w: 1.2 },
        { mod: 0x10, label: '右Ctrl', sub: '⌃', w: 1.3 },
        { gap: 0.3 },
        { usage: 80, label: '←', title: 'Left Arrow' },
        { usage: 81, label: '↓', title: 'Down Arrow' },
        { usage: 79, label: '→', title: 'Right Arrow' },
        { gap: 0.3 },
        { usage: 98, label: '0', title: 'Num 0', w: 2.0 },
        { usage: 99, label: '.', title: 'Num .' },
        { gap: 1.0 },
      ],
    },
  ]);

  const KEYBOARD_KEYS = Object.freeze(
    KEYBOARD_ROWS.flatMap((row) => row.keys).filter((k) => typeof k.usage === 'number')
  );

  const KEY_LABEL_MAP = Object.freeze(
    KEYBOARD_KEYS.reduce((acc, k) => {
      acc[k.usage] = k.title && k.title.startsWith('Num ') ? k.title : k.label;
      return acc;
    }, {})
  );

  const MODIFIER_MAP = Object.freeze(
    MODIFIER_KEYS.reduce((acc, m) => {
      acc[m.bit] = m;
      return acc;
    }, {})
  );

  const BROWSER_CODE_TO_HID = Object.freeze({
    // Letters
    KeyA: { usage: 4 }, KeyB: { usage: 5 }, KeyC: { usage: 6 }, KeyD: { usage: 7 },
    KeyE: { usage: 8 }, KeyF: { usage: 9 }, KeyG: { usage: 10 }, KeyH: { usage: 11 },
    KeyI: { usage: 12 }, KeyJ: { usage: 13 }, KeyK: { usage: 14 }, KeyL: { usage: 15 },
    KeyM: { usage: 16 }, KeyN: { usage: 17 }, KeyO: { usage: 18 }, KeyP: { usage: 19 },
    KeyQ: { usage: 20 }, KeyR: { usage: 21 }, KeyS: { usage: 22 }, KeyT: { usage: 23 },
    KeyU: { usage: 24 }, KeyV: { usage: 25 }, KeyW: { usage: 26 }, KeyX: { usage: 27 },
    KeyY: { usage: 28 }, KeyZ: { usage: 29 },
    // Digits
    Digit1: { usage: 30 }, Digit2: { usage: 31 }, Digit3: { usage: 32 }, Digit4: { usage: 33 },
    Digit5: { usage: 34 }, Digit6: { usage: 35 }, Digit7: { usage: 36 }, Digit8: { usage: 37 },
    Digit9: { usage: 38 }, Digit0: { usage: 39 },
    // Controls & symbols
    Enter: { usage: 40 }, Escape: { usage: 41 }, Backspace: { usage: 42 }, Tab: { usage: 43 },
    Space: { usage: 44 }, Minus: { usage: 45 }, Equal: { usage: 46 }, BracketLeft: { usage: 47 },
    BracketRight: { usage: 48 }, Backslash: { usage: 49 }, IntlBackslash: { usage: 49 },
    Semicolon: { usage: 51 }, Quote: { usage: 52 }, Backquote: { usage: 53 }, Comma: { usage: 54 },
    Period: { usage: 55 }, Slash: { usage: 56 }, CapsLock: { usage: 57 },
    // Function keys
    F1: { usage: 58 }, F2: { usage: 59 }, F3: { usage: 60 }, F4: { usage: 61 },
    F5: { usage: 62 }, F6: { usage: 63 }, F7: { usage: 64 }, F8: { usage: 65 },
    F9: { usage: 66 }, F10: { usage: 67 }, F11: { usage: 68 }, F12: { usage: 69 },
    F13: { usage: 104 }, F14: { usage: 105 }, F15: { usage: 106 }, F16: { usage: 107 },
    F17: { usage: 108 }, F18: { usage: 109 }, F19: { usage: 110 }, F20: { usage: 111 },
    F21: { usage: 112 }, F22: { usage: 113 }, F23: { usage: 114 }, F24: { usage: 115 },
    // Navigation
    PrintScreen: { usage: 70 }, ScrollLock: { usage: 71 }, Pause: { usage: 72 },
    Insert: { usage: 73 }, Home: { usage: 74 }, PageUp: { usage: 75 },
    Delete: { usage: 76 }, End: { usage: 77 }, PageDown: { usage: 78 },
    ArrowRight: { usage: 79 }, ArrowLeft: { usage: 80 }, ArrowDown: { usage: 81 }, ArrowUp: { usage: 82 },
    ContextMenu: { usage: 101 },
    // Numpad
    NumLock: { usage: 83 }, NumpadDivide: { usage: 84 }, NumpadMultiply: { usage: 85 },
    NumpadSubtract: { usage: 86 }, NumpadAdd: { usage: 87 }, NumpadEnter: { usage: 88 },
    Numpad1: { usage: 89 }, Numpad2: { usage: 90 }, Numpad3: { usage: 91 },
    Numpad4: { usage: 92 }, Numpad5: { usage: 93 }, Numpad6: { usage: 94 },
    Numpad7: { usage: 95 }, Numpad8: { usage: 96 }, Numpad9: { usage: 97 },
    Numpad0: { usage: 98 }, NumpadDecimal: { usage: 99 },
    // Modifiers
    ControlLeft: { mod: 0x01 }, ShiftLeft: { mod: 0x02 }, AltLeft: { mod: 0x04 }, MetaLeft: { mod: 0x08 },
    ControlRight: { mod: 0x10 }, ShiftRight: { mod: 0x20 }, AltRight: { mod: 0x40 }, MetaRight: { mod: 0x80 },
  });

  const SYSTEM_KEYS = Object.freeze([
    { bit: 1, label: '关机' },
    { bit: 2, label: '睡眠' },
    { bit: 4, label: '唤醒' },
  ]);

  const MEDIA_KEYS = Object.freeze([
    {
      group: 1,
      byteIndex: 1,
      title: '音频与播放控制',
      items: [
        { bit: 1, label: '音量+' },
        { bit: 2, label: '音量-' },
        { bit: 4, label: '静音' },
        { bit: 8, label: '播放/暂停' },
        { bit: 16, label: '下一首' },
        { bit: 32, label: '上一首' },
        { bit: 64, label: '停止' },
        { bit: 128, label: '弹出 Eject' },
      ],
    },
    {
      group: 2,
      byteIndex: 2,
      title: '浏览器与邮件',
      items: [
        { bit: 1, label: '邮件' },
        { bit: 2, label: '网页搜索' },
        { bit: 4, label: '网页收藏' },
        { bit: 8, label: '网页主页' },
        { bit: 16, label: '网页返回' },
        { bit: 32, label: '网页向前' },
        { bit: 64, label: '网页停止' },
        { bit: 128, label: '刷新' },
      ],
    },
    {
      group: 3,
      byteIndex: 3,
      title: '系统与媒体应用',
      items: [
        { bit: 1, label: '播放器' },
        { bit: 2, label: '资源管理器' },
        { bit: 4, label: '计算器' },
        { bit: 8, label: '屏幕保存' },
        { bit: 16, label: '我的电脑' },
        { bit: 32, label: '最小化' },
        { bit: 64, label: 'Record' },
        { bit: 128, label: 'Rewind' },
      ],
    },
  ]);

  function assertSwitchId(switchId) {
    if (!Number.isInteger(switchId) || switchId < 1 || switchId > 12) {
      throw new RangeError('开关编号必须为 1 到 12 的整数');
    }
  }

  function assertMode(mode) {
    if (!Number.isInteger(mode) || mode < 1 || mode > 4) {
      throw new RangeError('触发模式必须为 1 到 4 的整数');
    }
  }

  function normalizeDelay(delay10ms) {
    const val = Number(delay10ms ?? 0);
    if (!Number.isInteger(val) || val < 0 || val > 32767) {
      throw new RangeError('延时必须为 0 到 32767 的整数（单位 x10ms）');
    }
    return val;
  }

  function encodeInt8(val) {
    const n = Number(val ?? 0);
    if (!Number.isInteger(n) || n < -127 || n > 127) {
      throw new RangeError('位移/滚轮值必须为 -127 到 127 的整数');
    }
    return n < 0 ? (256 + n) & 0xFF : n & 0xFF;
  }

  function createPacket(cmd) {
    const buf = new Uint8Array(REPORT_LEN);
    buf[0] = HEADER_OUT[0];
    buf[1] = HEADER_OUT[1];
    buf[2] = cmd & 0xFF;
    return buf;
  }

  function buildKeyboardPacket({ switchId, modifierMask = 0, keyCodes = [], mode = 1, delay10ms = 0 }) {
    assertSwitchId(switchId);
    assertMode(mode);
    const delay = normalizeDelay(delay10ms);
    if (!Array.isArray(keyCodes) || keyCodes.length > 6) {
      throw new RangeError('最多只允许设置 6 个普通按键');
    }
    const buf = createPacket(CMD.KEYBOARD);
    buf[3] = switchId;
    buf[4] = modifierMask & 0xFF;
    for (let i = 0; i < keyCodes.length; i++) {
      buf[5 + i] = keyCodes[i] & 0xFF;
    }
    buf[11] = mode;
    buf[12] = delay & 0xFF;
    buf[13] = (delay >> 8) & 0xFF;
    return buf;
  }

  function buildRelativeMousePacket({ switchId, buttonMask = 0, dx = 0, dy = 0, wheel = 0, mode = 1, delay10ms = 0 }) {
    assertSwitchId(switchId);
    assertMode(mode);
    const delay = normalizeDelay(delay10ms);
    const buf = createPacket(CMD.RELATIVE_MOUSE);
    buf[3] = switchId;
    buf[4] = buttonMask & 0x07;
    buf[5] = encodeInt8(dx);
    buf[6] = encodeInt8(dy);
    buf[7] = encodeInt8(wheel);
    buf[8] = mode;
    buf[9] = delay & 0xFF;
    buf[10] = (delay >> 8) & 0xFF;
    return buf;
  }

  function buildMultimediaPacket({ switchId, subType, byte1 = 0, byte2 = 0, byte3 = 0, mode = 1, delay10ms = 0 }) {
    assertSwitchId(switchId);
    assertMode(mode);
    if (subType !== 1 && subType !== 2) {
      throw new RangeError('多媒体子类型必须为 1（系统按键）或 2（媒体按键）');
    }
    const delay = normalizeDelay(delay10ms);
    const buf = createPacket(CMD.MULTIMEDIA);
    buf[3] = switchId;
    buf[4] = subType;
    buf[5] = byte1 & 0xFF;
    buf[6] = subType === 2 ? (byte2 & 0xFF) : 0;
    buf[7] = subType === 2 ? (byte3 & 0xFF) : 0;
    buf[8] = mode;
    buf[9] = delay & 0xFF;
    buf[10] = (delay >> 8) & 0xFF;
    return buf;
  }

  function normalizeAbsCoord(target, screenSize) {
    if (!Number.isFinite(screenSize) || screenSize <= 0) {
      throw new RangeError('屏幕分辨率必须大于 0');
    }
    const raw = Math.trunc((4096 * Number(target ?? 0)) / Number(screenSize));
    return Math.max(0, Math.min(4095, raw));
  }

  function buildAbsoluteMousePacket({
    switchId,
    buttonMask = 0,
    targetX = 0,
    targetY = 0,
    screenW = 1920,
    screenH = 1080,
    wheel = 0,
    mode = 1,
    delay10ms = 0,
  }) {
    assertSwitchId(switchId);
    assertMode(mode);
    const delay = normalizeDelay(delay10ms);
    const absX = normalizeAbsCoord(targetX, screenW);
    const absY = normalizeAbsCoord(targetY, screenH);
    const buf = createPacket(CMD.ABSOLUTE_MOUSE);
    buf[3] = switchId;
    buf[4] = buttonMask & 0x07;
    buf[5] = absX & 0xFF;
    buf[6] = (absX >> 8) & 0xFF;
    buf[7] = absY & 0xFF;
    buf[8] = (absY >> 8) & 0xFF;
    buf[9] = encodeInt8(wheel);
    buf[10] = mode;
    buf[11] = delay & 0xFF;
    buf[12] = (delay >> 8) & 0xFF;
    return buf;
  }

  function buildLedPacket(ledMode) {
    if (!Number.isInteger(ledMode) || ledMode < 0 || ledMode > 2) {
      throw new RangeError('灯光模式必须为 0（常灭）、1（常亮）或 2（动作亮）');
    }
    const buf = createPacket(CMD.LED);
    buf[3] = ledMode;
    return buf;
  }

  function buildSystemPacket(op) {
    if (op === SYSTEM_OP.FIRMWARE_UPGRADE) {
      throw new RangeError('固件升级模式（0x01）已禁用，避免无固件时误触');
    }
    if (!Number.isInteger(op) || op < 2 || op > 4) {
      throw new RangeError('系统操作码必须为 2 到 4 的整数');
    }
    const buf = createPacket(CMD.SYSTEM);
    buf[3] = op;
    return buf;
  }

  function toUint8Array(input) {
    if (input instanceof Uint8Array) return input;
    if (ArrayBuffer.isView(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    if (input instanceof ArrayBuffer) {
      return new Uint8Array(input);
    }
    throw new TypeError('输入报文必须为 DataView、Uint8Array 或 ArrayBuffer');
  }

  function formatHex(bytes, maxLen = 64) {
    const arr = toUint8Array(bytes);
    const slice = arr.length > maxLen ? arr.slice(0, maxLen) : arr;
    const hex = Array.from(slice)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ');
    return arr.length > maxLen ? `${hex} ...` : hex;
  }

  function parseInputReport(input) {
    const raw = toUint8Array(input);
    if (raw.length >= 5 && raw[0] === HEADER_IN[0] && raw[1] === HEADER_IN[1]) {
      if (raw[2] === 0xB1) {
        return {
          type: 'telemetry',
          rssiDbm: -(256 - raw[3]),
          voltageV: Number((raw[4] / 50).toFixed(2)),
          raw,
        };
      }
      if (raw[2] === 0xB2 && raw.length >= 10) {
        return {
          type: 'pairing',
          slot: raw[3],
          idHex: Array.from(raw.slice(4, 10))
            .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
            .join(' '),
          raw,
        };
      }
    }
    return { type: 'unknown', raw };
  }

  function formatModifierNames(mask) {
    return MODIFIER_KEYS.filter((m) => (mask & m.bit) !== 0).map((m) => m.label);
  }

  function formatMouseButtons(mask) {
    return MOUSE_BUTTONS.filter((b) => (mask & b.bit) !== 0).map((b) => b.label);
  }

  function summarizeProfile(profile) {
    if (!profile || !profile.kind) return '未配置';
    const modeObj = MODES.find((m) => m.value === profile.mode);
    const modeTag = modeObj ? modeObj.label : '';
    if (profile.kind === 'keyboard') {
      const mods = formatModifierNames(profile.modifierMask || 0);
      const keys = (profile.keyCodes || []).map((c) => KEY_LABEL_MAP[c] || `#${c}`);
      const combo = [...mods, ...keys].join(' + ') || '空键盘';
      return `${combo}${modeTag ? ` · ${modeTag}` : ''}`;
    }
    if (profile.kind === 'relative_mouse') {
      const parts = [];
      const btns = formatMouseButtons(profile.buttonMask || 0);
      if (btns.length) parts.push(btns.join('+'));
      if (profile.dx) parts.push(`X${profile.dx > 0 ? '+' : ''}${profile.dx}`);
      if (profile.dy) parts.push(`Y${profile.dy > 0 ? '+' : ''}${profile.dy}`);
      if (profile.wheel) parts.push(`滚轮${profile.wheel > 0 ? '上' : '下'}${Math.abs(profile.wheel)}`);
      return `${parts.join(' ') || '空鼠标'}${modeTag ? ` · ${modeTag}` : ''}`;
    }
    if (profile.kind === 'multimedia') {
      if (profile.subType === 1) {
        const hit = SYSTEM_KEYS.find((k) => k.bit === profile.byte1);
        return `系统:${hit ? hit.label : `0x${(profile.byte1 || 0).toString(16)}`}`;
      }
      const names = [];
      for (const grp of MEDIA_KEYS) {
        const val = grp.byteIndex === 1 ? profile.byte1 : grp.byteIndex === 2 ? profile.byte2 : profile.byte3;
        const hit = grp.items.find((k) => k.bit === val);
        if (hit) names.push(hit.label);
      }
      return `媒体:${names.join('+') || '未选'}`;
    }
    if (profile.kind === 'absolute_mouse') {
      const btns = formatMouseButtons(profile.buttonMask || 0).join('+');
      const pos = `(${profile.targetX ?? 0},${profile.targetY ?? 0})`;
      return `绝对${btns ? ` ${btns}` : ''} ${pos}`;
    }
    return '未配置';
  }

  function buildPacketFromProfile(switchId, profile) {
    if (!profile || !profile.kind) {
      throw new Error(`开关 ${switchId} 尚未配置`);
    }
    const common = {
      switchId,
      mode: profile.mode ?? 1,
      delay10ms: profile.delay10ms ?? 0,
    };
    switch (profile.kind) {
      case 'keyboard':
        return buildKeyboardPacket({
          ...common,
          modifierMask: profile.modifierMask ?? 0,
          keyCodes: profile.keyCodes ?? [],
        });
      case 'relative_mouse':
        return buildRelativeMousePacket({
          ...common,
          buttonMask: profile.buttonMask ?? 0,
          dx: profile.dx ?? 0,
          dy: profile.dy ?? 0,
          wheel: profile.wheel ?? 0,
        });
      case 'multimedia':
        return buildMultimediaPacket({
          ...common,
          subType: profile.subType ?? 2,
          byte1: profile.byte1 ?? 0,
          byte2: profile.byte2 ?? 0,
          byte3: profile.byte3 ?? 0,
        });
      case 'absolute_mouse':
        return buildAbsoluteMousePacket({
          ...common,
          buttonMask: profile.buttonMask ?? 0,
          targetX: profile.targetX ?? 0,
          targetY: profile.targetY ?? 0,
          screenW: profile.screenW ?? 1920,
          screenH: profile.screenH ?? 1080,
          wheel: profile.wheel ?? 0,
        });
      default:
        throw new Error(`未知的配置类型: ${profile.kind}`);
    }
  }

  const KMS4Protocol = Object.freeze({
    VID,
    PID,
    USAGE_PAGE,
    USAGE,
    REPORT_ID,
    REPORT_LEN,
    HEADER_OUT,
    HEADER_IN,
    CMD,
    SYSTEM_OP,
    LED_MODES,
    MODES,
    MOUSE_BUTTONS,
    MODIFIER_KEYS,
    MODIFIER_MAP,
    KEYBOARD_ROWS,
    KEYBOARD_KEYS,
    KEY_LABEL_MAP,
    BROWSER_CODE_TO_HID,
    SYSTEM_KEYS,
    MEDIA_KEYS,
    encodeInt8,
    normalizeAbsCoord,
    buildKeyboardPacket,
    buildRelativeMousePacket,
    buildMultimediaPacket,
    buildAbsoluteMousePacket,
    buildLedPacket,
    buildSystemPacket,
    buildPacketFromProfile,
    parseInputReport,
    formatHex,
    summarizeProfile,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = KMS4Protocol;
  }
  if (global) {
    global.KMS4Protocol = KMS4Protocol;
  }
})(typeof window !== 'undefined' ? window : globalThis);
