(function () {
  'use strict';

  const P = window.KMS4Protocol;
  const STORAGE_KEY = 'kms4_wf_profiles_v1';
  const MAX_LOGS = 200;

  const state = {
    device: null,
    activeSwitch: 1,
    activeTab: 'keyboard',
    mode: 1,
    delay10ms: 0,
    recording: false,
    // Active form drafts
    kb: { modifierMask: 0, keyCodes: [] },
    mouse: { buttonMask: 0, dxDir: 1, dx: 0, dyDir: -1, dy: 0, wheelDir: 1, wheel: 0 },
    media: { subType: 2, sysBit: 0, byte1: 0, byte2: 0, byte3: 0 },
    absMouse: { buttonMask: 0, screenW: 1920, screenH: 1080, targetX: 100, targetY: 100, wheelDir: 1, wheel: 0 },
    ledMode: 2,
    profiles: {}, // { "1": profileObj, ... }
    logs: [],
    modalCallback: null,
  };

  const $ = (id) => document.getElementById(id);

  function loadProfiles() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.profiles = parsed;
        }
      }
    } catch (_) {
      state.profiles = {};
    }
  }

  function saveProfiles() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.profiles));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  let toastTimer = null;
  function showToast(msg, kind = 'info') {
    const el = $('toast');
    el.textContent = msg;
    el.className = `toast show ${kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 2600);
  }

  function timestamp() {
    const d = new Date();
    const p = (n, l = 2) => String(n).padStart(l, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
  }

  function addLog(kind, label, bytes) {
    const line = `[${timestamp()}] ${label}${bytes ? ' | ' + P.formatHex(bytes) : ''}`;
    state.logs.push({ kind, line });
    if (state.logs.length > MAX_LOGS) state.logs.shift();

    const body = $('logBody');
    const div = document.createElement('div');
    div.className = `log-line ${kind}`;
    div.textContent = line;
    body.appendChild(div);
    while (body.childElementCount > MAX_LOGS) {
      body.removeChild(body.firstChild);
    }
    body.scrollTop = body.scrollHeight;
    $('logCount').textContent = `${state.logs.length} 条记录`;
  }

  function clearLogs() {
    state.logs = [];
    $('logBody').innerHTML = '';
    $('logCount').textContent = '0 条记录';
  }

  function openConfirm(title, desc, onConfirm) {
    $('modalTitle').textContent = title;
    $('modalDesc').textContent = desc;
    state.modalCallback = onConfirm;
    $('confirmModal').classList.remove('hidden');
  }

  function closeConfirm() {
    state.modalCallback = null;
    $('confirmModal').classList.add('hidden');
  }

  function checkEnvironment() {
    const banner = $('envBanner');
    if (!window.isSecureContext) {
      $('envBannerTitle').textContent = '当前页面不是安全上下文（不支持 WebHID）';
      $('envBannerText').textContent = '请勿直接双击打开 HTML 文件（file://）。请运行 start-mac.command 或 start-win.bat，并访问 http://127.0.0.1:8765/。';
      banner.classList.remove('hidden');
      $('btnConnect').disabled = true;
      return false;
    }
    if (!('hid' in navigator)) {
      $('envBannerTitle').textContent = '当前浏览器不支持 WebHID';
      $('envBannerText').textContent = '请使用桌面版 Google Chrome 或 Microsoft Edge 打开本页面。Safari / Firefox 暂不支持 WebHID。';
      banner.classList.remove('hidden');
      $('btnConnect').disabled = true;
      return false;
    }
    banner.classList.add('hidden');
    return true;
  }

  function getTargetCollection(device) {
    if (!device || !Array.isArray(device.collections)) return null;
    return device.collections.find((c) => c.usagePage === P.USAGE_PAGE && c.usage === P.USAGE) || device.collections[0] || null;
  }

  function formatReportBits(reports) {
    if (!Array.isArray(reports) || !reports.length) return '-';
    return reports.map((r) => {
      const totalBits = (r.items || []).reduce((s, it) => s + (it.reportSize || 0) * (it.reportCount || 0), 0);
      return `ID=${r.reportId ?? 0}:${Math.ceil(totalBits / 8)}B`;
    }).join(',');
  }

  function updateConnectionUI() {
    const d = state.device;
    const connected = Boolean(d && d.opened);
    const pill = $('statusPill');
    pill.classList.toggle('connected', connected);
    $('statusText').textContent = connected ? '接收器已连接' : '未连接接收器';
    $('btnConnect').disabled = connected || !('hid' in navigator) || !window.isSecureContext;
    $('btnDisconnect').disabled = !connected;

    if (connected) {
      const vid = d.vendorId.toString(16).toUpperCase().padStart(4, '0');
      const pid = d.productId.toString(16).toUpperCase().padStart(4, '0');
      const col = getTargetCollection(d);
      const up = col ? col.usagePage.toString(16).toUpperCase().padStart(4, '0') : '????';
      const u = col ? col.usage.toString(16).toUpperCase().padStart(4, '0') : '????';
      const inInfo = col ? formatReportBits(col.inputReports) : '-';
      const outInfo = col ? formatReportBits(col.outputReports) : '-';
      $('deviceMeta').textContent = `${d.productName || 'USB DEVICE'} · ${vid}:${pid} · UP 0x${up}/0x${u} · In(${inInfo}) Out(${outInfo})`;
    } else {
      $('deviceMeta').textContent = '';
    }
  }

  function onInputReport(event) {
    const parsed = P.parseInputReport(event.data);
    if (parsed.type === 'telemetry') {
      const rssi = parsed.rssiDbm;
      const volt = parsed.voltageV;
      $('rssiVal').textContent = String(rssi);
      $('voltVal').textContent = volt.toFixed(2);
      $('voltNote').textContent = volt >= 2.8 ? '电量正常' : volt >= 2.4 ? '电量偏低' : '建议更换电池';

      const pct = Math.max(0, Math.min(100, Math.round(((rssi + 100) / 100) * 100)));
      const bar = $('rssiBar');
      bar.style.width = `${pct}%`;
      const quality = $('rssiQuality');
      if (rssi > -75) {
        quality.textContent = '信号良好';
        quality.style.color = '#166534';
        bar.style.background = '#1f9d55';
      } else if (rssi > -90) {
        quality.textContent = '信号一般';
        quality.style.color = '#b45309';
        bar.style.background = '#f59e0b';
      } else {
        quality.textContent = '信号过弱';
        quality.style.color = '#b42318';
        bar.style.background = '#d92d20';
      }
      addLog('rx', `RX <- 信号强度 ${rssi} dBm, 电压 ${volt.toFixed(2)} V (ID=${event.reportId})`, parsed.raw);
    } else if (parsed.type === 'pairing') {
      if (parsed.slot >= 0 && parsed.slot <= 2) {
        $(`pairSlot${parsed.slot}`).textContent = parsed.idHex;
      }
      addLog('rx', `RX <- 配对发射器 槽位 ${parsed.slot}: ${parsed.idHex}`, parsed.raw);
      showToast(`已收到发射器 ${parsed.slot + 1} ID`, 'ok');
    } else {
      addLog('rx', `RX <- 未知报文 (ID=${event.reportId}, len=${parsed.raw.length})`, parsed.raw);
    }
  }

  async function attachDevice(device) {
    if (state.device && state.device !== device) {
      await disconnectDevice();
    }
    if (!device.opened) {
      await device.open();
    }
    device.removeEventListener('inputreport', onInputReport);
    device.addEventListener('inputreport', onInputReport);
    state.device = device;
    updateConnectionUI();
    addLog('info', `已连接: ${device.productName || 'USB DEVICE'} (ReportID=${P.REPORT_ID})`);
    showToast('接收器已连接', 'ok');
  }

  async function connectDevice() {
    if (!checkEnvironment()) return;
    try {
      const devices = await navigator.hid.requestDevice({
        filters: [
          {
            vendorId: P.VID,
            productId: P.PID,
            usagePage: P.USAGE_PAGE,
            usage: P.USAGE,
          },
        ],
      });
      if (!devices.length) return;
      await attachDevice(devices[0]);
    } catch (err) {
      addLog('err', `连接失败: ${err.message || err}`);
      showToast(`连接失败: ${err.message || err}`, 'err');
    }
  }

  async function disconnectDevice() {
    if (!state.device) return;
    const dev = state.device;
    state.device = null;
    try {
      dev.removeEventListener('inputreport', onInputReport);
      if (dev.opened) await dev.close();
    } catch (_) {
      // Ignore close errors
    }
    updateConnectionUI();
    addLog('info', '已断开接收器连接');
  }

  async function sendPacket(packet, desc) {
    if (!state.device || !state.device.opened) {
      showToast('请先点击右上角“连接接收器”', 'err');
      addLog('err', `未连接设备，无法发送: ${desc}`);
      return false;
    }
    try {
      await state.device.sendReport(P.REPORT_ID, packet);
      addLog('tx', `TX -> ${desc} (ID=${P.REPORT_ID})`, packet);
      return true;
    } catch (err) {
      addLog('err', `发送失败 (${desc}): ${err.message || err}`);
      showToast(`写入失败: ${err.message || err}`, 'err');
      return false;
    }
  }

  function renderSwitches() {
    const grid = $('switchGrid');
    grid.innerHTML = '';
    for (let id = 1; id <= 12; id++) {
      const profile = state.profiles[String(id)];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `switch-card${state.activeSwitch === id ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="sw-name"><span>开关 ${id}</span>${profile ? '<span class="sw-badge" title="已有本地配置"></span>' : ''}</span>
        <span class="sw-summary">${escapeHtml(P.summarizeProfile(profile))}</span>
      `;
      btn.addEventListener('click', () => selectSwitch(id));
      grid.appendChild(btn);
    }
    $('activeSwitchLabel').textContent = `开关 ${state.activeSwitch}`;
    document.querySelectorAll('.js-sw-label').forEach((el) => {
      el.textContent = `开关 ${state.activeSwitch}`;
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function selectSwitch(id) {
    state.activeSwitch = id;
    const saved = state.profiles[String(id)];
    if (saved) {
      state.mode = saved.mode ?? 1;
      state.delay10ms = saved.delay10ms ?? 0;
      if (saved.kind === 'keyboard') {
        state.kb.modifierMask = saved.modifierMask ?? 0;
        state.kb.keyCodes = Array.isArray(saved.keyCodes) ? saved.keyCodes.slice(0, 6) : [];
        switchTab('keyboard');
      } else if (saved.kind === 'relative_mouse') {
        state.mouse.buttonMask = saved.buttonMask ?? 0;
        state.mouse.dxDir = (saved.dx ?? 0) < 0 ? -1 : 1;
        state.mouse.dx = Math.abs(saved.dx ?? 0);
        state.mouse.dyDir = (saved.dy ?? 0) > 0 ? 1 : -1;
        state.mouse.dy = Math.abs(saved.dy ?? 0);
        state.mouse.wheelDir = (saved.wheel ?? 0) < 0 ? -1 : 1;
        state.mouse.wheel = Math.abs(saved.wheel ?? 0);
        switchTab('mouse');
      } else if (saved.kind === 'multimedia') {
        state.media.subType = saved.subType ?? 2;
        if (state.media.subType === 1) {
          state.media.sysBit = saved.byte1 ?? 0;
        } else {
          state.media.byte1 = saved.byte1 ?? 0;
          state.media.byte2 = saved.byte2 ?? 0;
          state.media.byte3 = saved.byte3 ?? 0;
        }
        switchTab('multimedia');
      } else if (saved.kind === 'absolute_mouse') {
        state.absMouse.buttonMask = saved.buttonMask ?? 0;
        state.absMouse.screenW = saved.screenW ?? 1920;
        state.absMouse.screenH = saved.screenH ?? 1080;
        state.absMouse.targetX = saved.targetX ?? 100;
        state.absMouse.targetY = saved.targetY ?? 100;
        state.absMouse.wheelDir = (saved.wheel ?? 0) < 0 ? -1 : 1;
        state.absMouse.wheel = Math.abs(saved.wheel ?? 0);
        switchTab('abs_mouse');
      }
    }
    syncAllViews();
  }

  function switchTab(tabId) {
    if (state.recording && tabId !== 'keyboard') {
      setRecording(false);
    }
    state.activeTab = tabId;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabId}`);
    });
  }

  function renderModes() {
    const grid = $('modeGrid');
    grid.innerHTML = '';
    for (const m of P.MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mode-opt${state.mode === m.value ? ' active' : ''}`;
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        state.mode = m.value;
        renderModes();
      });
      grid.appendChild(btn);
    }
    const active = P.MODES.find((m) => m.value === state.mode);
    $('modeDesc').textContent = active ? active.desc : '';
    $('inputDelay').value = String(state.delay10ms);
    $('delayMs').textContent = `= ${state.delay10ms * 10} ms`;
    $('delayRow').classList.toggle('dimmed', state.mode === 3);
  }

  function renderKeyboardChips() {
    const modChips = $('modChips');
    modChips.innerHTML = '';
    const activeMods = P.MODIFIER_KEYS.filter((m) => (state.kb.modifierMask & m.bit) !== 0);
    $('modCount').textContent = `${activeMods.length} 个`;
    if (!activeMods.length) {
      modChips.innerHTML = '<span class="chip-empty">未选择修饰键</span>';
    } else {
      for (const m of activeMods) {
        const el = document.createElement('span');
        el.className = 'chip mod';
        el.innerHTML = `${m.label} (${m.macLabel}) <button type="button" aria-label="移除">×</button>`;
        el.querySelector('button').addEventListener('click', () => {
          state.kb.modifierMask &= ~m.bit;
          renderKeyboard();
        });
        modChips.appendChild(el);
      }
    }

    const keyChips = $('keyChips');
    keyChips.innerHTML = '';
    $('keyCount').textContent = `${state.kb.keyCodes.length} / 6`;
    if (!state.kb.keyCodes.length) {
      keyChips.innerHTML = '<span class="chip-empty">未选择普通按键</span>';
    } else {
      for (const usage of state.kb.keyCodes) {
        const label = P.KEY_LABEL_MAP[usage] || `#${usage}`;
        const el = document.createElement('span');
        el.className = 'chip';
        el.innerHTML = `${escapeHtml(label)} <button type="button" aria-label="移除">×</button>`;
        el.querySelector('button').addEventListener('click', () => {
          state.kb.keyCodes = state.kb.keyCodes.filter((c) => c !== usage);
          renderKeyboard();
        });
        keyChips.appendChild(el);
      }
    }
  }

  function renderKeyboard() {
    const container = $('virtualKeyboard');
    const unitPx = 36;
    const gapPx = 4;
    container.innerHTML = '';

    for (const row of P.KEYBOARD_ROWS) {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';
      for (const item of row.keys) {
        if (item.gap) {
          const g = document.createElement('div');
          g.className = 'kb-gap';
          g.style.width = `${item.gap * unitPx + Math.max(0, item.gap - 1) * gapPx}px`;
          rowEl.appendChild(g);
          continue;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        const w = item.w || 1;
        btn.style.width = `${w * unitPx + (w - 1) * gapPx}px`;
        btn.title = item.title || item.label;
        const isMod = typeof item.mod === 'number';
        const selected = isMod
          ? (state.kb.modifierMask & item.mod) !== 0
          : state.kb.keyCodes.includes(item.usage);
        btn.className = `kb-key${isMod ? ' mod-key' : ''}${selected ? ' selected' : ''}`;
        btn.innerHTML = item.sub
          ? `<span>${escapeHtml(item.label)}</span><span class="sub">${escapeHtml(item.sub)}</span>`
          : `<span>${escapeHtml(item.label)}</span>`;
        btn.addEventListener('click', () => {
          if (isMod) {
            state.kb.modifierMask ^= item.mod;
          } else if (state.kb.keyCodes.includes(item.usage)) {
            state.kb.keyCodes = state.kb.keyCodes.filter((c) => c !== item.usage);
          } else {
            if (state.kb.keyCodes.length >= 6) {
              showToast('最多只允许设置 6 个普通按键', 'err');
              return;
            }
            state.kb.keyCodes.push(item.usage);
          }
          renderKeyboard();
        });
        rowEl.appendChild(btn);
      }
      container.appendChild(rowEl);
    }
    renderKeyboardChips();
  }

  function setRecording(on) {
    state.recording = on;
    const btn = $('btnRecordKey');
    btn.classList.toggle('btn-recording', on);
    btn.textContent = on ? '正在录制…（点击结束）' : '录制按键';
    if (on) {
      showToast('请按下要绑定的键盘组合，再次点击按钮结束录制');
    }
  }

  function onRecordKeyDown(e) {
    if (!state.recording) return;
    e.preventDefault();
    e.stopPropagation();
    const mapped = P.BROWSER_CODE_TO_HID[e.code];
    if (!mapped) {
      addLog('info', `未映射的浏览器按键 code: ${e.code}`);
      return;
    }
    if (mapped.mod) {
      state.kb.modifierMask |= mapped.mod;
    } else if (mapped.usage && !state.kb.keyCodes.includes(mapped.usage)) {
      if (state.kb.keyCodes.length >= 6) {
        showToast('最多只允许设置 6 个普通按键', 'err');
        return;
      }
      state.kb.keyCodes.push(mapped.usage);
    }
    renderKeyboard();
  }

  function renderMouseButtons(containerId, currentMask, onToggle) {
    const el = $(containerId);
    el.innerHTML = '';
    for (const b of P.MOUSE_BUTTONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle-btn${(currentMask & b.bit) !== 0 ? ' active' : ''}`;
      btn.textContent = b.label;
      btn.addEventListener('click', () => onToggle(b.bit));
      el.appendChild(btn);
    }
  }

  function renderRelativeMouse() {
    renderMouseButtons('relMouseBtns', state.mouse.buttonMask, (bit) => {
      state.mouse.buttonMask ^= bit;
      renderRelativeMouse();
    });
    $('relDxDir').value = String(state.mouse.dxDir);
    $('relDx').value = String(state.mouse.dx);
    $('relDyDir').value = String(state.mouse.dyDir);
    $('relDy').value = String(state.mouse.dy);
    $('relWheelDir').value = String(state.mouse.wheelDir);
    $('relWheel').value = String(state.mouse.wheel);
  }

  function renderMultimedia() {
    const isSys = state.media.subType === 1;
    $('mediaSubType').value = String(state.media.subType);
    $('mediaSystemPanel').style.display = isSys ? 'block' : 'none';
    $('mediaConsumerPanel').style.display = isSys ? 'none' : 'grid';

    const sysGroup = $('sysKeyGroup');
    sysGroup.innerHTML = '';
    for (const item of P.SYSTEM_KEYS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle-btn${state.media.sysBit === item.bit ? ' active' : ''}`;
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        state.media.sysBit = state.media.sysBit === item.bit ? 0 : item.bit;
        state.media.byte1 = 0;
        state.media.byte2 = 0;
        state.media.byte3 = 0;
        renderMultimedia();
      });
      sysGroup.appendChild(btn);
    }

    const consumer = $('mediaConsumerPanel');
    consumer.innerHTML = '';
    for (const grp of P.MEDIA_KEYS) {
      const card = document.createElement('div');
      card.className = 'sub-card';
      const fieldName = grp.byteIndex === 1 ? 'byte1' : grp.byteIndex === 2 ? 'byte2' : 'byte3';
      card.innerHTML = `<h3>${grp.title}</h3><div class="btn-toggle-group"></div>`;
      const btnWrap = card.querySelector('.btn-toggle-group');
      for (const item of grp.items) {
        const active = state.media[fieldName] === item.bit;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `toggle-btn${active ? ' active' : ''}`;
        btn.textContent = item.label;
        btn.addEventListener('click', () => {
          const next = active ? 0 : item.bit;
          // Original app allows selecting one media key at a time across pan_1/2/3
          state.media.byte1 = 0;
          state.media.byte2 = 0;
          state.media.byte3 = 0;
          state.media.sysBit = 0;
          state.media[fieldName] = next;
          renderMultimedia();
        });
        btnWrap.appendChild(btn);
      }
      consumer.appendChild(card);
    }
  }

  function updateAbsPreview() {
    try {
      const ax = P.normalizeAbsCoord(state.absMouse.targetX, state.absMouse.screenW);
      const ay = P.normalizeAbsCoord(state.absMouse.targetY, state.absMouse.screenH);
      $('absNormPreview').textContent = `X=${ax}, Y=${ay} (0..4095)`;
    } catch (err) {
      $('absNormPreview').textContent = err.message;
    }
  }

  function renderAbsMouse() {
    renderMouseButtons('absMouseBtns', state.absMouse.buttonMask, (bit) => {
      state.absMouse.buttonMask ^= bit;
      renderAbsMouse();
    });
    $('absW').value = String(state.absMouse.screenW);
    $('absH').value = String(state.absMouse.screenH);
    $('absX').value = String(state.absMouse.targetX);
    $('absY').value = String(state.absMouse.targetY);
    $('absWheelDir').value = String(state.absMouse.wheelDir);
    $('absWheel').value = String(state.absMouse.wheel);
    updateAbsPreview();
  }

  function renderLed() {
    const grid = $('ledGrid');
    grid.innerHTML = '';
    for (const m of P.LED_MODES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `led-card${state.ledMode === m.value ? ' active' : ''}`;
      card.innerHTML = `<strong>${m.label}</strong><span>${m.desc}</span>`;
      card.addEventListener('click', () => {
        state.ledMode = m.value;
        renderLed();
      });
      grid.appendChild(card);
    }
  }

  function syncAllViews() {
    renderSwitches();
    renderModes();
    renderKeyboard();
    renderRelativeMouse();
    renderMultimedia();
    renderAbsMouse();
    renderLed();
  }

  function clampInt(val, min, max, fallback = 0) {
    const n = Number.parseInt(val, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  async function saveAndWriteProfile(profile, label) {
    const id = state.activeSwitch;
    try {
      const packet = P.buildPacketFromProfile(id, profile);
      const ok = await sendPacket(packet, `写入开关 ${id} (${label})`);
      if (ok) {
        state.profiles[String(id)] = profile;
        saveProfiles();
        renderSwitches();
        showToast(`开关 ${id} 写入成功`, 'ok');
      }
    } catch (err) {
      showToast(err.message || String(err), 'err');
    }
  }

  function readDelay() {
    state.delay10ms = clampInt($('inputDelay').value, 0, 32767, 0);
    $('inputDelay').value = String(state.delay10ms);
    $('delayMs').textContent = `= ${state.delay10ms * 10} ms`;
    return state.delay10ms;
  }

  function bindEvents() {
    $('btnConnect').addEventListener('click', connectDevice);
    $('btnDisconnect').addEventListener('click', disconnectDevice);

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('inputDelay').addEventListener('input', readDelay);

    // Keyboard tab
    $('btnRecordKey').addEventListener('click', () => setRecording(!state.recording));
    $('btnClearKb').addEventListener('click', () => {
      state.kb.modifierMask = 0;
      state.kb.keyCodes = [];
      renderKeyboard();
    });
    $('btnWriteKb').addEventListener('click', () => {
      if (state.recording) setRecording(false);
      saveAndWriteProfile(
        {
          kind: 'keyboard',
          modifierMask: state.kb.modifierMask,
          keyCodes: state.kb.keyCodes.slice(0, 6),
          mode: state.mode,
          delay10ms: readDelay(),
        },
        '普通键盘'
      );
    });
    window.addEventListener('keydown', onRecordKeyDown, true);

    // Relative mouse tab
    $('relDxDir').addEventListener('change', (e) => { state.mouse.dxDir = Number(e.target.value); });
    $('relDx').addEventListener('input', (e) => { state.mouse.dx = clampInt(e.target.value, 0, 127, 0); });
    $('relDyDir').addEventListener('change', (e) => { state.mouse.dyDir = Number(e.target.value); });
    $('relDy').addEventListener('input', (e) => { state.mouse.dy = clampInt(e.target.value, 0, 127, 0); });
    $('relWheelDir').addEventListener('change', (e) => { state.mouse.wheelDir = Number(e.target.value); });
    $('relWheel').addEventListener('input', (e) => { state.mouse.wheel = clampInt(e.target.value, 0, 127, 0); });
    $('btnResetMouse').addEventListener('click', () => {
      state.mouse = { buttonMask: 0, dxDir: 1, dx: 0, dyDir: -1, dy: 0, wheelDir: 1, wheel: 0 };
      renderRelativeMouse();
    });
    $('btnWriteMouse').addEventListener('click', () => {
      saveAndWriteProfile(
        {
          kind: 'relative_mouse',
          buttonMask: state.mouse.buttonMask,
          dx: state.mouse.dx * state.mouse.dxDir,
          dy: state.mouse.dy * state.mouse.dyDir,
          wheel: state.mouse.wheel * state.mouse.wheelDir,
          mode: state.mode,
          delay10ms: readDelay(),
        },
        '普通鼠标'
      );
    });

    // Multimedia tab
    $('mediaSubType').addEventListener('change', (e) => {
      state.media.subType = Number(e.target.value);
      renderMultimedia();
    });
    $('btnClearMedia').addEventListener('click', () => {
      state.media.sysBit = 0;
      state.media.byte1 = 0;
      state.media.byte2 = 0;
      state.media.byte3 = 0;
      renderMultimedia();
    });
    $('btnWriteMedia').addEventListener('click', () => {
      const sub = state.media.subType;
      saveAndWriteProfile(
        {
          kind: 'multimedia',
          subType: sub,
          byte1: sub === 1 ? state.media.sysBit : state.media.byte1,
          byte2: sub === 2 ? state.media.byte2 : 0,
          byte3: sub === 2 ? state.media.byte3 : 0,
          mode: state.mode,
          delay10ms: readDelay(),
        },
        sub === 1 ? '系统按键' : '媒体按键'
      );
    });

    // Absolute mouse tab
    $('absW').addEventListener('input', (e) => { state.absMouse.screenW = clampInt(e.target.value, 1, 16384, 1920); updateAbsPreview(); });
    $('absH').addEventListener('input', (e) => { state.absMouse.screenH = clampInt(e.target.value, 1, 16384, 1080); updateAbsPreview(); });
    $('absX').addEventListener('input', (e) => { state.absMouse.targetX = clampInt(e.target.value, 0, 16384, 0); updateAbsPreview(); });
    $('absY').addEventListener('input', (e) => { state.absMouse.targetY = clampInt(e.target.value, 0, 16384, 0); updateAbsPreview(); });
    $('absWheelDir').addEventListener('change', (e) => { state.absMouse.wheelDir = Number(e.target.value); });
    $('absWheel').addEventListener('input', (e) => { state.absMouse.wheel = clampInt(e.target.value, 0, 127, 0); });
    $('btnReadScreen').addEventListener('click', () => {
      state.absMouse.screenW = window.screen.width || 1920;
      state.absMouse.screenH = window.screen.height || 1080;
      renderAbsMouse();
      showToast(`已读取分辨率 ${state.absMouse.screenW}×${state.absMouse.screenH}`, 'ok');
    });
    $('btnWriteAbsMouse').addEventListener('click', () => {
      saveAndWriteProfile(
        {
          kind: 'absolute_mouse',
          buttonMask: state.absMouse.buttonMask,
          screenW: state.absMouse.screenW,
          screenH: state.absMouse.screenH,
          targetX: state.absMouse.targetX,
          targetY: state.absMouse.targetY,
          wheel: state.absMouse.wheel * state.absMouse.wheelDir,
          mode: state.mode,
          delay10ms: readDelay(),
        },
        '绝对鼠标'
      );
    });

    // LED tab
    $('btnWriteLed').addEventListener('click', async () => {
      const ok = await sendPacket(P.buildLedPacket(state.ledMode), `设置灯光 mode=${state.ledMode}`);
      if (ok) showToast('灯光设置写入成功', 'ok');
    });

    // Test & Pairing tab
    $('btnSignalTest').addEventListener('click', async () => {
      $('rssiVal').textContent = '0';
      $('voltVal').textContent = '0.00';
      $('rssiBar').style.width = '0%';
      $('rssiQuality').textContent = '等待按键回报…';
      $('rssiQuality').style.color = 'var(--text-muted)';
      $('voltNote').textContent = '请按一下无线按键';
      const ok = await sendPacket(P.buildSystemPacket(P.SYSTEM_OP.SIGNAL_VOLTAGE_TEST), '开启信号电压测试');
      if (ok) showToast('已进入测试模式，请单击无线按键', 'ok');
    });

    $('btnPairMode').addEventListener('click', async () => {
      $('pairSlot0').textContent = '-';
      $('pairSlot1').textContent = '-';
      $('pairSlot2').textContent = '-';
      const ok = await sendPacket(P.buildSystemPacket(P.SYSTEM_OP.PAIRING), '进入配对模式');
      if (ok) showToast('已进入配对模式，请单击发射器并等待10秒重启', 'ok');
    });

    $('btnFactoryReset').addEventListener('click', () => {
      openConfirm(
        '确认恢复出厂设置？',
        '此操作将向接收器发送 57 AB 56 02，清除接收器内所有已配对发射器与全部按键设置信息。是否继续？',
        async () => {
          const ok = await sendPacket(P.buildSystemPacket(P.SYSTEM_OP.FACTORY_RESET), '恢复出厂设置');
          if (ok) showToast('已发送恢复出厂设置指令', 'ok');
        }
      );
    });

    $('btnFwUpgrade').addEventListener('click', () => {
      openConfirm(
        '警告：确认进入固件升级模式？',
        '此操作将发送 57 AB 56 01，使接收器进入待升级状态（需配套官方升级软件刷写固件）。日常使用请勿触发！是否确认继续？',
        async () => {
          const ok = await sendPacket(P.buildSystemPacket(P.SYSTEM_OP.FIRMWARE_UPGRADE), '进入固件升级模式');
          if (ok) showToast('已发送固件升级模式指令', 'ok');
        }
      );
    });

    // Modal
    $('modalCancel').addEventListener('click', closeConfirm);
    $('modalOk').addEventListener('click', async () => {
      const cb = state.modalCallback;
      closeConfirm();
      if (cb) await cb();
    });
    $('confirmModal').addEventListener('click', (e) => {
      if (e.target === $('confirmModal')) closeConfirm();
    });

    // Profile Import / Export / Batch Write
    $('btnExportJson').addEventListener('click', () => {
      const payload = {
        schema: 'kms4-wf-profiles-v1',
        exportedAt: new Date().toISOString(),
        ledMode: state.ledMode,
        profiles: state.profiles,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kms4-wf-config-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('已导出 JSON 配置文件', 'ok');
    });

    $('btnImportJson').addEventListener('click', () => $('fileImportJson').click());
    $('fileImportJson').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || typeof data.profiles !== 'object') {
          throw new Error('JSON 缺少 profiles 字段');
        }
        state.profiles = data.profiles;
        if (Number.isInteger(data.ledMode) && data.ledMode >= 0 && data.ledMode <= 2) {
          state.ledMode = data.ledMode;
        }
        saveProfiles();
        selectSwitch(state.activeSwitch);
        showToast('已导入配置方案', 'ok');
      } catch (err) {
        showToast(`导入失败: ${err.message || err}`, 'err');
      }
    });

    $('btnWriteAll').addEventListener('click', async () => {
      const ids = Object.keys(state.profiles)
        .map((k) => Number(k))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 12)
        .sort((a, b) => a - b);
      if (!ids.length) {
        showToast('本地尚未保存任何开关配置', 'err');
        return;
      }
      if (!state.device || !state.device.opened) {
        showToast('请先连接接收器', 'err');
        return;
      }
      let okCount = 0;
      for (const id of ids) {
        try {
          const pkt = P.buildPacketFromProfile(id, state.profiles[String(id)]);
          const ok = await sendPacket(pkt, `批量写入开关 ${id}`);
          if (ok) okCount++;
          await new Promise((r) => setTimeout(r, 80));
        } catch (err) {
          addLog('err', `跳过开关 ${id}: ${err.message || err}`);
        }
      }
      showToast(`批量写入完成：${okCount} / ${ids.length}`, okCount === ids.length ? 'ok' : 'err');
    });

    // Log clear
    $('btnClearLog').addEventListener('click', clearLogs);

    // WebHID hotplug events
    if ('hid' in navigator) {
      navigator.hid.addEventListener('connect', async (e) => {
        const d = e.device;
        if (d.vendorId === P.VID && d.productId === P.PID) {
          const col = getTargetCollection(d);
          if (col && col.usagePage === P.USAGE_PAGE && col.usage === P.USAGE) {
            try {
              await attachDevice(d);
            } catch (err) {
              addLog('err', `自动重连失败: ${err.message || err}`);
            }
          }
        }
      });
      navigator.hid.addEventListener('disconnect', (e) => {
        if (state.device === e.device) {
          state.device = null;
          updateConnectionUI();
          addLog('info', '接收器已拔出');
          showToast('接收器已断开');
        }
      });
    }
  }

  async function tryAutoConnect() {
    if (!('hid' in navigator) || !window.isSecureContext) return;
    try {
      const devices = await navigator.hid.getDevices();
      const target = devices.find((d) => {
        if (d.vendorId !== P.VID || d.productId !== P.PID) return false;
        const col = getTargetCollection(d);
        return Boolean(col && col.usagePage === P.USAGE_PAGE && col.usage === P.USAGE);
      });
      if (target) {
        await attachDevice(target);
      }
    } catch (err) {
      addLog('err', `检查已授权设备失败: ${err.message || err}`);
    }
  }

  function init() {
    loadProfiles();
    syncAllViews();
    bindEvents();
    checkEnvironment();
    updateConnectionUI();
    tryAutoConnect();
  }

  init();
})();
