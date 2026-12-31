// UI Builder, 16kHz Voice-Activity Capture & Local Whisper Controller for Turning Mode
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

      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap:6px;">
        <button type="button" class="btn" id="tm-undo-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="undoTurnModeMove()">Undo</button>
        <button type="button" class="btn" id="tm-redo-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="redoTurnModeMove()">Redo</button>
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="toggleWhisperMic()">Mic</button>
        <button type="button" class="btn" id="tm-reset-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="initTurnModeSession()">Reset</button>
      </div>

      <div style="display:flex; align-items:center; gap:6px; font-size:0.74rem; color:var(--muted);">
        <select id="tm-whisper-model" onchange="onWhisperModelChange()" style="background:#18181b; color:var(--text); border:1px solid var(--border); border-radius:5px; padding:3px 5px; font-size:0.74rem;">
          <option value="Xenova/whisper-tiny.en">Tiny (Fast)</option>
          <option value="Xenova/whisper-base.en">Base (Accurate)</option>
        </select>
        <span style="white-space:nowrap;">Gate:</span>
        <input type="range" id="tm-mic-gate" min="0.02" max="0.16" step="0.005" value="0.045" style="flex:1;" />
        <div style="width:55px; height:6px; background:#27272a; border-radius:3px; overflow:hidden;">
          <div id="tm-vu-bar" style="width:0%; height:100%; background:#22c55e; transition:width 0.04s;"></div>
        </div>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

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
  }
}

function onWhisperModelChange() {
  if (isWhisperMicActive) {
    stopWhisperMic();
    toggleWhisperMic();
  } else {
    ensureWhisperTinyReady().catch(() => {});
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
// 16kHz PCM Downsampler + Voice Activity Burst Detector -> Whisper
// ============================================================================
let whisperAudioCtx = null;
let whisperMicStream = null;
let whisperProcessor = null;
let isWhisperMicActive = false;
let isWhisperDecoding = false;
const whisperPendingClips = [];

function downsampleTo16k(float32Buf, inputSampleRate) {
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

async function processWhisperClipQueue() {
  if (isWhisperDecoding || whisperPendingClips.length === 0) return;
  isWhisperDecoding = true;
  const fb = document.getElementById('tm-feedback');

  while (whisperPendingClips.length > 0) {
    const clip16k = whisperPendingClips.shift();
    try {
      const rawText = await transcribeFloat32AudioWithWhisper(clip16k);
      if (!isTurningMode()) break;

      // Ignore [BLANK_AUDIO] / empty brackets without wiping out the previous turn confirmation
      const visibleText = rawText.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
      if (!visibleText) continue;

      const actions = parseWhisperSyllableOutput(visibleText);
      const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
      const labels = [];

      for (const act of actions) {
        if (act.move) {
          handleTurnModeInput(act.move);
          labels.push(act.label);
        } else if (act.command === 'go' && execMode === 'buffered') {
          applyBufferedTurns();
          labels.push('Go');
        }
      }

      if (fb) {
        if (labels.length > 0) {
          fb.style.color = 'var(--good)';
          fb.textContent = `Whisper: "${visibleText}" → ${labels.join(' ')}`;
        } else {
          fb.style.color = 'var(--muted)';
          fb.textContent = `Whisper heard "${visibleText}" (no turn matched)`;
        }
      }
    } catch (err) {
      if (fb) {
        fb.style.color = 'var(--bad)';
        fb.textContent = 'Whisper decode error: ' + (err.message || err);
      }
    }
  }
  isWhisperDecoding = false;
}

async function toggleWhisperMic() {
  if (isWhisperMicActive) {
    stopWhisperMic();
    return;
  }

  const fb = document.getElementById('tm-feedback');
  const btn = document.getElementById('tm-mic-btn');
  if (btn) btn.disabled = true;

  try {
    await ensureWhisperTinyReady();

    whisperMicStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    whisperAudioCtx = new AudioCtx();
    const source = whisperAudioCtx.createMediaStreamSource(whisperMicStream);
    const sampleRate = whisperAudioCtx.sampleRate;

    whisperProcessor = whisperAudioCtx.createScriptProcessor(2048, 1, 1);

    const preRollChunks = [];
    let activeChunks = [];
    let inSpeech = false;
    let silenceMs = 0;
    let voicedMs = 0;
    let noiseFloor = 0.015;
    let calibBlocks = 10;

    whisperProcessor.onaudioprocess = (e) => {
      if (!isWhisperMicActive) return;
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
        preRollChunks.push(copy);
        if (preRollChunks.length > 5) preRollChunks.shift(); // ~210ms pre-roll

        if (rms > startThresh) {
          inSpeech = true;
          silenceMs = 0;
          voicedMs = blockMs;
          activeChunks = [...preRollChunks, copy];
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
        if (silenceMs >= 220 || totalMs >= 3500) {
          if (voicedMs >= 85) {
            const totalSamples = activeChunks.reduce((sum, c) => sum + c.length, 0);
            // Pad 160ms of trailing silence so Whisper never cuts off the final syllable
            const padSamples = Math.round(sampleRate * 0.16);
            const merged = new Float32Array(totalSamples + padSamples);
            let offset = 0;
            for (const c of activeChunks) {
              merged.set(c, offset);
              offset += c.length;
            }
            const audio16k = downsampleTo16k(merged, sampleRate);
            whisperPendingClips.push(audio16k);
            processWhisperClipQueue();
          }
          inSpeech = false;
          activeChunks = [];
          silenceMs = 0;
          voicedMs = 0;
          preRollChunks.length = 0;
        }
      }
    };

    source.connect(whisperProcessor);
    whisperProcessor.connect(whisperAudioCtx.destination);

    isWhisperMicActive = true;
    if (btn) {
      btn.disabled = false;
      btn.classList.add('listening');
      btn.textContent = 'Stop';
    }
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Whisper listening — speak single turns or rapid bursts (TiGaTu)...';
    }
  } catch (err) {
    if (btn) btn.disabled = false;
    if (fb) {
      fb.style.color = 'var(--bad)';
      fb.textContent = 'Mic/Whisper error: ' + (err.message || err);
    }
  }
}

function stopWhisperMic() {
  isWhisperMicActive = false;
  if (whisperProcessor) {
    try { whisperProcessor.disconnect(); } catch (e) {}
    whisperProcessor = null;
  }
  if (whisperMicStream) {
    whisperMicStream.getTracks().forEach(t => t.stop());
    whisperMicStream = null;
  }
  if (whisperAudioCtx) {
    whisperAudioCtx.close().catch(() => {});
    whisperAudioCtx = null;
  }
  const btn = document.getElementById('tm-mic-btn');
  if (btn) {
    btn.classList.remove('listening');
    btn.textContent = 'Mic';
  }
  const vu = document.getElementById('tm-vu-bar');
  if (vu) vu.style.width = '0%';
}
