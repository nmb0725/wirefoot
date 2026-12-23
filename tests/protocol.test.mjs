import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../web/protocol.js');

function assertBytes(buf, expectedPrefix, label) {
  assert.equal(buf.length, 64, `${label}: report length must be 64`);
  for (let i = 0; i < expectedPrefix.length; i++) {
    assert.equal(
      buf[i],
      expectedPrefix[i],
      `${label}: byte[${i}] expected 0x${expectedPrefix[i].toString(16)}, got 0x${buf[i].toString(16)}`
    );
  }
  for (let i = expectedPrefix.length; i < 64; i++) {
    assert.equal(buf[i], 0x00, `${label}: padding byte[${i}] must be 0x00`);
  }
}

// 1. Constants & keymap sanity
assert.equal(P.VID, 0x24AE);
assert.equal(P.PID, 0x2013);
assert.equal(P.USAGE_PAGE, 0xFF00);
assert.equal(P.USAGE, 0x0001);
assert.equal(P.REPORT_ID, 0);
assert.equal(P.MODIFIER_KEYS.length, 8);
assert.equal(P.KEYBOARD_KEYS.length, 108, 'must match all 108 non-modifier keys in Knight20 MainFrm');
const uniqueUsages = new Set(P.KEYBOARD_KEYS.map((k) => k.usage));
assert.equal(uniqueUsages.size, 108, 'all 108 normal key usage codes must be unique');

// 2. Keyboard packet (LCtrl+LShift+A, switch 1, auto mode=4, delay=0x0102 = 258 * 10ms)
{
  const pkt = P.buildKeyboardPacket({
    switchId: 1,
    modifierMask: 0x01 | 0x02,
    keyCodes: [0x04],
    mode: 4,
    delay10ms: 258,
  });
  assertBytes(pkt, [0x57, 0xAB, 0x01, 0x01, 0x03, 0x04, 0, 0, 0, 0, 0, 0x04, 0x02, 0x01], 'keyboard');
}

// 3. Keyboard packet max 6 keys & validation
{
  const pkt = P.buildKeyboardPacket({
    switchId: 12,
    modifierMask: 0x80 | 0x10,
    keyCodes: [4, 5, 6, 7, 8, 9],
    mode: 1,
    delay10ms: 0,
  });
  assertBytes(pkt, [0x57, 0xAB, 0x01, 12, 0x90, 4, 5, 6, 7, 8, 9, 1, 0, 0], 'keyboard-6keys');
  assert.throws(() => P.buildKeyboardPacket({ switchId: 0 }), RangeError);
  assert.throws(() => P.buildKeyboardPacket({ switchId: 13 }), RangeError);
  assert.throws(() => P.buildKeyboardPacket({ switchId: 1, keyCodes: [1, 2, 3, 4, 5, 6, 7] }), RangeError);
  assert.throws(() => P.buildKeyboardPacket({ switchId: 1, mode: 5 }), RangeError);
}

// 4. Relative mouse packet (left+middle=5, dx=-10, dy=20, wheel=-3, mode=2, delay=50)
{
  const pkt = P.buildRelativeMousePacket({
    switchId: 3,
    buttonMask: 1 | 4,
    dx: -10,
    dy: 20,
    wheel: -3,
    mode: 2,
    delay10ms: 50,
  });
  assertBytes(pkt, [0x57, 0xAB, 0x02, 3, 5, 246, 20, 253, 2, 50, 0], 'relative-mouse');
  assert.throws(() => P.buildRelativeMousePacket({ switchId: 1, dx: -128 }), RangeError);
  assert.throws(() => P.buildRelativeMousePacket({ switchId: 1, wheel: 128 }), RangeError);
}

// 5. Multimedia packet: system key (sleep=2) & media keys (vol+=1, home=8, calc=4)
{
  const sysPkt = P.buildMultimediaPacket({
    switchId: 2,
    subType: 1,
    byte1: 2,
    byte2: 99, // must be ignored when subType === 1
    byte3: 88,
    mode: 1,
    delay10ms: 5,
  });
  assertBytes(sysPkt, [0x57, 0xAB, 0x03, 2, 1, 2, 0, 0, 1, 5, 0], 'multimedia-system');

  const mediaPkt = P.buildMultimediaPacket({
    switchId: 4,
    subType: 2,
    byte1: 1,
    byte2: 8,
    byte3: 4,
    mode: 3,
    delay10ms: 0x0201,
  });
  assertBytes(mediaPkt, [0x57, 0xAB, 0x03, 4, 2, 1, 8, 4, 3, 0x01, 0x02], 'multimedia-media');
}

// 6. Absolute mouse packet (960,540 on 1920x1080 -> 2048,2048 = 0x0800)
{
  const pkt = P.buildAbsoluteMousePacket({
    switchId: 5,
    buttonMask: 2,
    targetX: 960,
    targetY: 540,
    screenW: 1920,
    screenH: 1080,
    wheel: 5, // scroll up = +5
    mode: 1,
    delay10ms: 10,
  });
  assertBytes(pkt, [0x57, 0xAB, 0x04, 5, 2, 0x00, 0x08, 0x00, 0x08, 5, 1, 10, 0], 'absolute-mouse');

  const clamped = P.buildAbsoluteMousePacket({
    switchId: 6,
    buttonMask: 1,
    targetX: 9999,
    targetY: -10,
    screenW: 1920,
    screenH: 1080,
    wheel: -4, // scroll down = -4 (252)
    mode: 2,
    delay10ms: 0,
  });
  assertBytes(clamped, [0x57, 0xAB, 0x04, 6, 1, 0xFF, 0x0F, 0x00, 0x00, 252, 2, 0, 0], 'absolute-mouse-clamp');
}

// 7. LED & System packets
assertBytes(P.buildLedPacket(0), [0x57, 0xAB, 0x55, 0x00], 'led-off');
assertBytes(P.buildLedPacket(1), [0x57, 0xAB, 0x55, 0x01], 'led-on');
assertBytes(P.buildLedPacket(2), [0x57, 0xAB, 0x55, 0x02], 'led-action');
assert.throws(() => P.buildSystemPacket(P.SYSTEM_OP.FIRMWARE_UPGRADE), RangeError);
assert.throws(() => P.buildSystemPacket(0), RangeError);
assert.throws(() => P.buildSystemPacket(5), RangeError);
assertBytes(P.buildSystemPacket(P.SYSTEM_OP.FACTORY_RESET), [0x57, 0xAB, 0x56, 0x02], 'sys-reset');
assertBytes(P.buildSystemPacket(P.SYSTEM_OP.PAIRING), [0x57, 0xAB, 0x56, 0x03], 'sys-pair');
assertBytes(P.buildSystemPacket(P.SYSTEM_OP.SIGNAL_VOLTAGE_TEST), [0x57, 0xAB, 0x56, 0x04], 'sys-test');

// 8. Input report parsing (including DataView with non-zero byteOffset)
{
  const backing = new Uint8Array(70);
  backing.set([0x57, 0xCD, 0xB1, 200, 150], 4);
  const dv = new DataView(backing.buffer, 4, 64);
  const parsed = P.parseInputReport(dv);
  assert.equal(parsed.type, 'telemetry');
  assert.equal(parsed.rssiDbm, -56);
  assert.equal(parsed.voltageV, 3.0);
}

{
  const backing = new Uint8Array(70);
  backing.set([0x57, 0xCD, 0xB2, 2, 0x01, 0xAB, 0xCD, 0xEF, 0x12, 0x34], 2);
  const dv = new DataView(backing.buffer, 2, 64);
  const parsed = P.parseInputReport(dv);
  assert.equal(parsed.type, 'pairing');
  assert.equal(parsed.slot, 2);
  assert.equal(parsed.idHex, '01 AB CD EF 12 34');
}

{
  const unknown = P.parseInputReport(new Uint8Array([0x01, 0x02, 0x03]));
  assert.equal(unknown.type, 'unknown');
}

// 9. Profile summary & buildPacketFromProfile
{
  const profile = { kind: 'keyboard', modifierMask: 0x08, keyCodes: [6], mode: 1, delay10ms: 0 };
  const summary = P.summarizeProfile(profile);
  assert.ok(summary.includes('左Win') && summary.includes('C'));
  const pkt = P.buildPacketFromProfile(7, profile);
  assertBytes(pkt, [0x57, 0xAB, 0x01, 7, 0x08, 6, 0, 0, 0, 0, 0, 1, 0, 0], 'from-profile');
}

console.log('ALL KMS4-WF protocol tests passed.');
