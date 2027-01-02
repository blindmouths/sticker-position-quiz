// UI Builder, Live CTC ONNX Voice Recognizer & CTC Dataset Recorder for Turning Mode
function ensureTurningModeUI() {
  const modeSel = document.getElementById('quiz-mode');
  if (modeSel && ![...modeSel.options].some(o => o.value === 'turn')) {
    const opt = document.createElement('option');
    opt.value = 'turn';
    opt.textContent = 'Turning Mode (Interactive Cube)';
    modeSel.appendChild(opt);
  }

  const displaySel = document.getElementById('display-mode');
  const displayGroup = displaySel ? displaySel.closest('.control-group') : null;
  if (displayGroup && !document.getElementById('tm-settings-group')) {
    const tGroup = document.createElement('div');
    tGroup.className = 'control-group hidden';
    tGroup.id = 'tm-settings-group';
    tGroup.style.gridColumn = '1 / -1';
    tGroup.innerHTML = `
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px; background:#121215; padding:8px; border-radius:8px; border:1px solid var(--border);">
        <div class="control-group">
          <label>Starting State</label>
          <select id="tm-start-mode" onchange="onTurnModeSettingChange(true)">
            <option value="solved">Solved Cube</option>
            <option value="scramble">Random Scramble</option>
            <option value="custom">Custom Setup Moves</option>
          </select>
        </div>
        <div class="control-group">
          <label>Execution Mode</label>
          <select id="tm-exec-mode" onchange="onTurnModeSettingChange(false)">
            <option value="immediate">Immediate (Turn-by-Turn)</option>
            <option value="buffered">Queue Sequence → Go</option>
          </select>
        </div>
        <div class="control-group" id="tm-batch-style-group">
          <label>Queued Go Behavior</label>
          <select id="tm-batch-style" onchange="saveSettings()">
            <option value="step">Step Through Turns</option>
            <option value="instant">Jump to End State</option>
          </select>
        </div>
        <div class="control-group">
          <label>Turn Animation</label>
          <select id="tm-anim" onchange="saveSettings()">
            <option value="on">Animated Turns</option>
            <option value="off">Instant Snap</option>
          </select>
        </div>
        <div class="control-group">
          <label>Notation Format</label>
          <select id="tm-notation" onchange="onTurnModeSettingChange(false)">
            <option value="syllable">Syllables (TaRiBu)</option>
            <option value="wca">WCA (U R' B2)</option>
          </select>
        </div>
        <div class="control-group">
          <label>Scramble Display</label>
          <select id="tm-show-scramble" onchange="onTurnModeSettingChange(false)">
            <option value="hide">Hidden</option>
            <option value="show">Show Scramble</option>
          </select>
        </div>
        <div class="control-group">
          <label>Move History Display</label>
          <select id="tm-show-moves" onchange="onTurnModeSettingChange(false)">
            <option value="hide">Hidden</option>
            <option value="show">Show Moves</option>
          </select>
        </div>
        <div class="control-group">
          <label>Cross Color (Markers)</label>
          <select id="tm-cross-color" onchange="onTurnModeSettingChange(false)">
            <option value="off">None</option>
            <option value="2">2 (White)</option>
            <option value="3">3 (Red)</option>
            <option value="5">5 (Blue)</option>
            <option value="7">7 (Green)</option>
            <option value="11">11 (Orange)</option>
            <option value="13">13 (Yellow)</option>
          </select>
        </div>
        <div class="control-group hidden" id="tm-mark-cross-group">
          <label>Mark Solved Cross</label>
          <select id="tm-mark-cross" onchange="onTurnModeSettingChange(false)">
            <option value="on">Mark Cross Edges</option>
            <option value="off">Off</option>
          </select>
        </div>
        <div class="control-group hidden" id="tm-mark-f2l-group">
          <label>Mark Solved F2L</label>
          <select id="tm-mark-f2l" onchange="onTurnModeSettingChange(false)">
            <option value="on">Mark F2L (w/ Adj Cross)</option>
            <option value="off">Off</option>
          </select>
        </div>
      </div>
    `;
    displayGroup.parentNode.insertBefore(tGroup, displayGroup.nextSibling);
  }

  const canvasEl = document.getElementById('cubeCanvas');
  if (canvasEl && !document.getElementById('tm-workspace')) {
    const ws = document.createElement('div');
    ws.id = 'tm-workspace';
    ws.className = 'hidden';
    ws.style.cssText = 'width: 100%; max-width: 400px; margin: 6px auto 12px auto; display: flex; flex-direction: column; gap: 8px;';

    const rows = ['a', 'u', 'i'];
    const gridHtml = rows.map(v => {
      const btns = TURN_CONSONANT_ORDER.map(({ c, name }) => {
        const syl = c + v;
        return `<button type="button" class="btn" style="padding:8px 0; font-weight:700; font-size:0.95rem;" title="${name}" onclick="clickTurnButton('${syl}')">${syl}</button>`;
      }).join('');
      return `<div style="display:grid; grid-template-columns: repeat(6, 1fr); gap: 5px;">${btns}</div>`;
    }).join('');

    ws.innerHTML = `
      <div id="tm-custom-setup-box" class="hidden" style="display:flex; gap:6px;">
        <input type="text" id="tm-custom-setup-input" placeholder="Paste/type setup (TaRi or U R')..." style="flex:1; background:#18181b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.85rem;" onkeydown="if(event.key==='Enter'){event.preventDefault();applyCustomSetupFromInput();}" />
        <button type="button" class="btn btn-primary" style="padding:6px 10px; font-size:0.82rem;" onclick="applyCustomSetupFromInput()">Set</button>
      </div>

      <div id="tm-buffer-box" class="hidden" style="background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:6px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <div id="tm-buffer-text" style="flex:1; font-family:monospace; font-size:0.95rem; color:var(--accent); overflow-x:auto; white-space:nowrap;">(empty queue)</div>
        <button type="button" class="btn" style="padding:5px 9px; font-size:0.8rem;" onclick="deleteBufferedTurn()">Delete</button>
        <button type="button" class="btn btn-primary" style="padding:5px 12px; font-size:0.82rem;" onclick="applyBufferedTurns()">Go</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:5px;">${gridHtml}</div>

      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr 1fr 1fr; gap:5px;">
        <button type="button" class="btn" id="tm-undo-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="undoTurnModeMove()">Undo</button>
        <button type="button" class="btn" id="tm-redo-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="redoTurnModeMove()">Redo</button>
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleCtcVoiceMic()">Mic</button>
        <button type="button" class="btn" id="tm-load-onnx-btn" style="padding:7px 2px; font-size:0.78rem;" onclick="triggerOnnxFilePicker()">Load .ONNX</button>
        <button type="button" class="btn" id="tm-reset-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="initTurnModeSession()">Reset</button>
      </div>
      <input type="file" id="tm-onnx-file-input" accept=".onnx" class="hidden" onchange="handleOnnxFileSelected(event)" />

      <div style="display:flex; align-items:center; gap:6px; font-size:0.74rem; color:var(--muted);">
        <span style="white-space:nowrap;">Mic Gate:</span>
        <input type="range" id="tm-mic-gate" min="0.02" max="0.16" step="0.005" value="0.045" style="flex:1;" />
        <div style="width:65px; height:6px; background:#27272a; border-radius:3px; overflow:hidden;">
          <div id="tm-vu-bar" style="width:0%; height:100%; background:#22c55e; transition:width 0.04s;"></div>
        </div>
        <button type="button" class="btn" style="padding:3px 7px; font-size:0.72rem;" onclick="toggleCtcRecorderPanel()">CTC Data</button>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

      <div id="tm-ctc-panel" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem;">
          <strong style="color:var(--text);">CTC Voice Dataset Recorder</strong>
          <span id="tm-ctc-progress" style="color:var(--good); font-weight:700;">0 / 100 recorded</span>
        </div>

        <div style="background:#18181b; border:1px solid var(--border); border-radius:6px; padding:8px; display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:var(--muted);">
            <span id="tm-ctc-step-label">Prompt 1 of 100</span>
            <span id="tm-ctc-clip-badge" style="color:var(--muted);">Not recorded yet</span>
          </div>
          <div id="tm-ctc-prompt-text" style="text-align:center; font-size:1.45rem; font-weight:800; letter-spacing:2px; color:var(--accent); padding:4px 0;">Ta</div>
          <div style="display:grid; grid-template-columns: 0.7fr 1.6fr 0.7fr; gap:5px;">
            <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="stepCtcPrompt(-1)">← Prev</button>
            <button type="button" class="btn btn-primary" id="tm-ctc-rec-btn" style="padding:6px 4px; font-size:0.82rem;" onclick="toggleCtcPromptRecording()">Record Prompt</button>
            <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="stepCtcPrompt(1)">Next →</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1.5fr 0.8fr 0.7fr; gap:6px;">
          <button type="button" class="btn btn-primary" id="tm-ctc-export-btn" style="padding:6px 4px; font-size:0.78rem;" onclick="exportCtcDatasetZip()">Download .ZIP</button>
          <button type="button" class="btn" style="padding:6px 4px; font-size:0.75rem;" onclick="clearAllCtcDataset()">Clear All</button>
          <button type="button" class="btn" style="padding:6px 4px; font-size:0.75rem;" onclick="toggleCtcRecorderPanel(false)">Close</button>
        </div>
      </div>

      <div id="tm-displays-box" style="display:flex; flex-direction:column; gap:6px;">
        <div id="tm-scramble-display" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.82rem; word-break:break-word;"></div>
        <div id="tm-moves-display" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.82rem; word-break:break-word;"></div>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr 1.2fr; gap:6px;">
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('scramble')">Copy Scramble</button>
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('moves')">Copy Moves</button>
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('both')">Copy Both</button>
      </div>
    `;
    canvasEl.parentNode.insertBefore(ws, canvasEl.nextSibling);
    initCtcRecorderState();
    checkCachedOnnxIndicator();
  }
}

async function checkCachedOnnxIndicator() {
  const cached = await loadOnnxBytesFromIndexedDB();
  const btn = document.getElementById('tm-load-onnx-btn');
  if (btn && cached) {
    btn.textContent = 'ONNX ✓';
    btn.title = 'CTC ONNX model cached offline (tap to replace)';
  }
}

function triggerOnnxFilePicker() {
  const inp = document.getElementById('tm-onnx-file-input');
  if (inp) inp.click();
}

async function handleOnnxFileSelected(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  const fb = document.getElementById('tm-feedback');
  try {
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = `Loading ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`;
    }
    const buf = await file.arrayBuffer();
    await createOrtSessionFromBuffer(buf);
    await saveOnnxBytesToIndexedDB(buf).catch(() => {});
    const btn = document.getElementById('tm-load-onnx-btn');
    if (btn) btn.textContent = 'ONNX ✓';
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = 'CTC ONNX model loaded & cached offline! Tap Mic to speak.';
    }
  } catch (err) {
    if (fb) {
      fb.style.color = 'var(--bad)';
      fb.textContent = 'Failed to load ONNX file: ' + (err.message || err);
    }
  } finally {
    event.target.value = '';
  }
}

function clickTurnButton(syllable) {
  const moves = parseMoveNotationString(syllable);
  if (moves.length > 0) {
    handleTurnModeInput(moves[0]);
  }
}

function onTurnModeSettingChange(reinitSession) {
  saveSettings();
  updateTurningModeUI();
  if (reinitSession) {
    initTurnModeSession();
  } else {
    draw();
  }
}

function updateTurningModeUI() {
  const active = isTurningMode();
  const ws = document.getElementById('tm-workspace');
  const settingsGrp = document.getElementById('tm-settings-group');
  if (ws) ws.classList.toggle('hidden', !active);
  if (settingsGrp) settingsGrp.classList.toggle('hidden', !active);
  if (!active) return;

  const startMode = document.getElementById('tm-start-mode')?.value || 'solved';
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  const notation = document.getElementById('tm-notation')?.value || 'syllable';
  const showScram = document.getElementById('tm-show-scramble')?.value === 'show';
  const showMoves = document.getElementById('tm-show-moves')?.value === 'show';
  const crossVal = document.getElementById('tm-cross-color')?.value || 'off';

  const setupBox = document.getElementById('tm-custom-setup-box');
  if (setupBox) setupBox.classList.toggle('hidden', startMode !== 'custom');

  const bufBox = document.getElementById('tm-buffer-box');
  const batchGrp = document.getElementById('tm-batch-style-group');
  if (bufBox) bufBox.classList.toggle('hidden', execMode !== 'buffered');
  if (batchGrp) batchGrp.classList.toggle('hidden', execMode !== 'buffered');

  const bufText = document.getElementById('tm-buffer-text');
  if (bufText) {
    bufText.textContent = turnModeState.bufferedMoves.length > 0
      ? formatMoveList(turnModeState.bufferedMoves, notation)
      : '(empty queue)';
  }

  const markCrossGrp = document.getElementById('tm-mark-cross-group');
  const markF2LGrp = document.getElementById('tm-mark-f2l-group');
  if (markCrossGrp) markCrossGrp.classList.toggle('hidden', crossVal === 'off');
  if (markF2LGrp) markF2LGrp.classList.toggle('hidden', crossVal === 'off');

  const undoBtn = document.getElementById('tm-undo-btn');
  const redoBtn = document.getElementById('tm-redo-btn');
  if (undoBtn) undoBtn.disabled = turnModeState.appliedMoves.length === 0;
  if (redoBtn) redoBtn.disabled = turnModeState.redoStack.length === 0;

  const scramEl = document.getElementById('tm-scramble-display');
  if (scramEl) {
    const hasScram = turnModeState.scrambleMoves.length > 0;
    scramEl.classList.toggle('hidden', !showScram || !hasScram);
    if (showScram && hasScram) {
      scramEl.innerHTML = `<strong style="color:var(--muted);">Scramble:</strong> <span style="color:var(--text);">${formatMoveList(turnModeState.scrambleMoves, notation)}</span>`;
    }
  }

  const movesEl = document.getElementById('tm-moves-display');
  if (movesEl) {
    movesEl.classList.toggle('hidden', !showMoves);
    if (showMoves) {
      const txt = turnModeState.appliedMoves.length > 0
        ? formatMoveList(turnModeState.appliedMoves, notation)
        : '(none yet)';
      movesEl.innerHTML = `<strong style="color:var(--muted);">Moves (${turnModeState.appliedMoves.length}):</strong> <span style="color:var(--accent);">${txt}</span>`;
    }
  }
}

// ============================================================================
// Live CTC ONNX Voice Recognizer + CTC Dataset Recorder
// ============================================================================
let ctcRecordedMap = {};
let ctcCurrentIdx = 0;
let ctcAudioCtx = null;
let ctcMicStream = null;
let ctcProcessor = null;
let micEngineMode = null;
let isCtcInferring = false;
const liveCtcClipQueue = [];

async function initCtcRecorderState() {
  try {
    const saved = await getAllCtcClipsFromDB();
    ctcRecordedMap = {};
    for (const item of saved) {
      ctcRecordedMap[item.promptIdx] = item;
    }
    const firstUnrecorded = CTC_DRILL_PROMPTS.findIndex((_, idx) => !ctcRecordedMap[idx]);
    ctcCurrentIdx = firstUnrecorded !== -1 ? firstUnrecorded : 0;
  } catch (e) {
    ctcRecordedMap = {};
    ctcCurrentIdx = 0;
  }
  updateCtcRecorderUI();
}

function updateCtcRecorderUI() {
  const total = CTC_DRILL_PROMPTS.length;
  const doneCount = Object.keys(ctcRecordedMap).length;
  const progEl = document.getElementById('tm-ctc-progress');
  const stepEl = document.getElementById('tm-ctc-step-label');
  const badgeEl = document.getElementById('tm-ctc-clip-badge');
  const promptEl = document.getElementById('tm-ctc-prompt-text');
  const recBtn = document.getElementById('tm-ctc-rec-btn');

  if (progEl) progEl.textContent = `${doneCount} / ${total} recorded`;
  if (stepEl) stepEl.textContent = `Prompt ${ctcCurrentIdx + 1} of ${total}`;

  const curPrompt = CTC_DRILL_PROMPTS[ctcCurrentIdx] || ['Ta'];
  if (promptEl) promptEl.textContent = curPrompt.join(' ');

  const existing = ctcRecordedMap[ctcCurrentIdx];
  if (badgeEl) {
    if (existing) {
      badgeEl.style.color = 'var(--good)';
      badgeEl.textContent = '✓ Recorded (tap Record to redo)';
    } else {
      badgeEl.style.color = 'var(--muted)';
      badgeEl.textContent = 'Not recorded yet';
    }
  }
  if (recBtn) {
    recBtn.textContent = micEngineMode === 'dataset'
      ? 'Listening... (Tap to Stop)'
      : (existing ? 'Re-Record Prompt' : 'Record Prompt');
  }
}

function toggleCtcRecorderPanel(forceOpen = null) {
  const panel = document.getElementById('tm-ctc-panel');
  if (!panel) return;
  const shouldOpen = forceOpen !== null ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  if (!shouldOpen && micEngineMode === 'dataset') {
    stopCtcMicEngine();
  }
  updateCtcRecorderUI();
}

function stepCtcPrompt(delta) {
  const total = CTC_DRILL_PROMPTS.length;
  ctcCurrentIdx = (ctcCurrentIdx + delta + total) % total;
  updateCtcRecorderUI();
}

function downsampleBufferTo16k(float32Buf, inputSampleRate) {
  if (inputSampleRate === 16000) return float32Buf;
  const ratio = inputSampleRate / 16000;
  const outLength = Math.round(float32Buf.length / ratio);
  const result = new Float32Array(outLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLength) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Buf.length; i++) {
      accum += float32Buf[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

async function processLiveCtcQueue() {
  if (isCtcInferring || liveCtcClipQueue.length === 0) return;
  isCtcInferring = true;
  const fb = document.getElementById('tm-feedback');

  while (liveCtcClipQueue.length > 0) {
    const audio16k = liveCtcClipQueue.shift();
    try {
      if (fb) {
        fb.style.color = 'var(--muted)';
        fb.textContent = 'CTC decoding...';
      }
      const syllables = await runCtcOnnxInference(audio16k);
      if (!isTurningMode()) break;

      if (syllables.length === 0) {
        if (fb) {
          fb.style.color = 'var(--muted)';
          fb.textContent = 'CTC: (no syllable detected)';
        }
        continue;
      }

      const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
      for (const syl of syllables) {
        if (syl === 'Go') {
          if (execMode === 'buffered') applyBufferedTurns();
        } else {
          const moves = parseMoveNotationString(syl);
          if (moves.length > 0) handleTurnModeInput(moves[0]);
        }
      }

      if (fb) {
        fb.style.color = 'var(--good)';
        fb.textContent = `CTC: ${syllables.join(' ')}`;
      }
    } catch (err) {
      if (fb) {
        fb.style.color = 'var(--bad)';
        fb.textContent = 'CTC inference error: ' + (err.message || err);
      }
    }
  }
  isCtcInferring = false;
}

async function toggleCtcVoiceMic() {
  if (micEngineMode === 'live') {
    stopCtcMicEngine();
    return;
  }
  if (micEngineMode === 'dataset') stopCtcMicEngine();

  const fb = document.getElementById('tm-feedback');
  const btn = document.getElementById('tm-mic-btn');
  if (btn) btn.disabled = true;

  try {
    await ensureCtcOnnxReady();
    const panel = document.getElementById('tm-ctc-panel');
    if (panel) panel.classList.add('hidden');
    await startCtcMicEngine('live');
  } catch (err) {
    if (fb) {
      fb.style.color = 'var(--bad)';
      fb.textContent = err.message || 'Load my_syllable_ctc.onnx first.';
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function toggleCtcPromptRecording() {
  if (micEngineMode === 'dataset') {
    stopCtcMicEngine();
    updateCtcRecorderUI();
    return;
  }
  if (micEngineMode === 'live') stopCtcMicEngine();
  await startCtcMicEngine('dataset');
  updateCtcRecorderUI();
}

async function startCtcMicEngine(mode) {
  const fb = document.getElementById('tm-feedback');
  try {
    ctcMicStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctcAudioCtx = new AudioCtx();
    const source = ctcAudioCtx.createMediaStreamSource(ctcMicStream);
    const sampleRate = ctcAudioCtx.sampleRate;

    ctcProcessor = ctcAudioCtx.createScriptProcessor(2048, 1, 1);

    const preRoll = [];
    let activeChunks = [];
    let inSpeech = false;
    let silenceMs = 0;
    let voicedMs = 0;
    let noiseFloor = 0.015;
    let calibBlocks = 8;

    const endSilenceThresholdMs = mode === 'live' ? 200 : 260;

    ctcProcessor.onaudioprocess = (e) => {
      if (!micEngineMode) return;
      const input = e.inputBuffer.getChannelData(0);
      const blockMs = (input.length / sampleRate) * 1000;

      let sumSq = 0;
      for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
      const rms = Math.sqrt(sumSq / input.length);

      const gateSlider = document.getElementById('tm-mic-gate');
      const minGate = gateSlider ? parseFloat(gateSlider.value) : 0.045;
      const startThresh = Math.max(minGate, noiseFloor * 2.5);
      const stopThresh = startThresh * 0.65;

      const vu = document.getElementById('tm-vu-bar');
      if (vu) {
        vu.style.width = `${Math.min(100, Math.round(rms * 420))}%`;
        vu.style.background = rms > startThresh ? '#22c55e' : '#52525b';
      }

      if (calibBlocks > 0) {
        noiseFloor = noiseFloor * 0.8 + rms * 0.2;
        calibBlocks--;
        return;
      }

      const copy = new Float32Array(input);
      if (!inSpeech) {
        if (rms < startThresh * 0.6) {
          noiseFloor = Math.max(0.008, noiseFloor * 0.96 + rms * 0.04);
        }
        preRoll.push(copy);
        if (preRoll.length > 5) preRoll.shift();

        if (rms > startThresh) {
          inSpeech = true;
          silenceMs = 0;
          voicedMs = blockMs;
          activeChunks = [...preRoll, copy];
        }
      } else {
        activeChunks.push(copy);
        if (rms > stopThresh) {
          voicedMs += blockMs;
          silenceMs = 0;
        } else {
          silenceMs += blockMs;
        }

        const totalMs = activeChunks.length * blockMs;
        if (silenceMs >= endSilenceThresholdMs || totalMs >= 4000) {
          if (voicedMs >= 85) {
            const totalSamples = activeChunks.reduce((sum, c) => sum + c.length, 0);
            const padSamples = Math.round(sampleRate * 0.12);
            const merged = new Float32Array(totalSamples + padSamples);
            let offset = 0;
            for (const c of activeChunks) {
              merged.set(c, offset);
              offset += c.length;
            }
            const audio16k = downsampleBufferTo16k(merged, sampleRate);

            if (micEngineMode === 'live') {
              liveCtcClipQueue.push(audio16k);
              processLiveCtcQueue();
            } else if (micEngineMode === 'dataset') {
              const wavBytes = encodeFloat32ToWavBytes(audio16k, 16000);
              const savedIdx = ctcCurrentIdx;
              const syllables = [...CTC_DRILL_PROMPTS[savedIdx]];
              const record = { promptIdx: savedIdx, syllables, wavBytes };
              ctcRecordedMap[savedIdx] = record;
              saveCtcClipToDB(record).catch(() => {});

              if (savedIdx + 1 < CTC_DRILL_PROMPTS.length) {
                ctcCurrentIdx = savedIdx + 1;
              }
              updateCtcRecorderUI();
              if (fb) {
                fb.style.color = 'var(--good)';
                fb.textContent = `Saved #${savedIdx + 1} (${syllables.join(' ')})! Speak #${ctcCurrentIdx + 1} now...`;
              }
            }
          }
          inSpeech = false;
          activeChunks = [];
          silenceMs = 0;
          voicedMs = 0;
          preRoll.length = 0;
        }
      }
    };

    source.connect(ctcProcessor);
    ctcProcessor.connect(ctcAudioCtx.destination);

    micEngineMode = mode;
    const micBtn = document.getElementById('tm-mic-btn');
    if (micBtn) {
      micBtn.classList.toggle('listening', mode === 'live');
      micBtn.textContent = mode === 'live' ? 'Stop' : 'Mic';
    }
    if (fb) {
      if (mode === 'live') {
        fb.style.color = 'var(--muted)';
        fb.textContent = 'Personal CTC Mic active — speak single turns or rapid bursts...';
      } else {
        fb.style.color = 'var(--accent)';
        fb.textContent = `Speak "${CTC_DRILL_PROMPTS[ctcCurrentIdx].join(' ')}" clearly...`;
      }
    }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Microphone access denied or unavailable.'; }
  }
}

function stopCtcMicEngine() {
  micEngineMode = null;
  if (ctcProcessor) {
    try { ctcProcessor.disconnect(); } catch (e) {}
    ctcProcessor = null;
  }
  if (ctcMicStream) {
    ctcMicStream.getTracks().forEach(t => t.stop());
    ctcMicStream = null;
  }
  if (ctcAudioCtx) {
    ctcAudioCtx.close().catch(() => {});
    ctcAudioCtx = null;
  }
  const micBtn = document.getElementById('tm-mic-btn');
  if (micBtn) {
    micBtn.classList.remove('listening');
    micBtn.textContent = 'Mic';
  }
  const vu = document.getElementById('tm-vu-bar');
  if (vu) vu.style.width = '0%';
}

async function clearAllCtcDataset() {
  if (micEngineMode === 'dataset') stopCtcMicEngine();
  ctcRecordedMap = {};
  ctcCurrentIdx = 0;
  await clearAllCtcClipsFromDB().catch(() => {});
  updateCtcRecorderUI();
  const fb = document.getElementById('tm-feedback');
  if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Cleared all recorded CTC training clips.'; }
}

function exportCtcDatasetZip() {
  const fb = document.getElementById('tm-feedback');
  const keys = Object.keys(ctcRecordedMap).map(Number).sort((a, b) => a - b);
  if (keys.length === 0) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Record at least a few prompts before downloading .ZIP.'; }
    return;
  }

  if (micEngineMode === 'dataset') {
    stopCtcMicEngine();
    updateCtcRecorderUI();
  }

  const encoder = new TextEncoder();
  const csvLines = ['file,syllables'];
  const zipFiles = [];

  for (const idx of keys) {
    const rec = ctcRecordedMap[idx];
    const numStr = String(idx + 1).padStart(3, '0');
    const relPath = `clips/${numStr}.wav`;
    csvLines.push(`${relPath},${rec.syllables.join(' ')}`);
    zipFiles.push({ name: relPath, bytes: rec.wavBytes });
  }

  zipFiles.unshift({ name: 'labels.csv', bytes: encoder.encode(csvLines.join('\n') + '\n') });

  const zipBlob = buildUncompressedZipBlob(zipFiles);
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ctc_training_data.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  if (fb) {
    fb.style.color = 'var(--good)';
    fb.textContent = `Downloaded ctc_training_data.zip (${keys.length} clips)!`;
  }
}
