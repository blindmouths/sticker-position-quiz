// UI Builder, TensorFlow.js Spectrogram CNN Trainer & Live Recognizer for Turning Mode
const TRAINER_ALL_LABELS = [...ALL_VOICE_LABELS, '_background_noise_'];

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
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleTfLiveMic()">Mic</button>
        <button type="button" class="btn" id="tm-train-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleVoiceTrainerPanel()">Train</button>
        <button type="button" class="btn" style="padding:7px 2px; font-size:0.82rem;" onclick="initTurnModeSession()">Reset</button>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

      <div id="tm-quick-fix-bar" class="hidden" style="background:#18181b; border:1px solid var(--border); border-radius:6px; padding:6px; display:flex; flex-direction:column; gap:4px;"></div>

      <div id="tm-trainer-panel" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text);">Neural Spectrogram Trainer</span>
          <label style="font-size:0.76rem; color:var(--muted); display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="checkbox" id="tm-train-auto" /> Auto-advance
          </label>
        </div>
        <div style="font-size:0.75rem; color:var(--muted);">
          1) Record 3–4 samples of <strong>Noise</strong> (stay silent) &amp; 3–4 samples per syllable (record both "ah" &amp; "uh" for "a"). 2) Tap <strong>Train Model</strong>.
        </div>
        <div id="tm-train-grid" style="display:grid; grid-template-columns: repeat(6, 1fr); gap:4px;"></div>
        <div style="display:grid; grid-template-columns: 1.4fr 1fr; gap:6px;">
          <button type="button" class="btn btn-primary" id="tm-rec-sample-btn" style="padding:7px 6px; font-size:0.82rem;" onclick="recordTfExampleForTarget()">Record "Ta" (1s)</button>
          <button type="button" class="btn" id="tm-train-model-btn" style="padding:7px 6px; font-size:0.82rem; border-color:#0284c7;" onclick="runTfModelTraining()">Train &amp; Save</button>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <button type="button" class="btn" id="tm-clear-single-btn" style="padding:4px 8px; font-size:0.75rem; white-space:nowrap;" onclick="clearSingleTfClass()">Clear Ta</button>
          <button type="button" class="btn" style="padding:4px 8px; font-size:0.75rem; white-space:nowrap;" onclick="clearAllTfClasses()">Clear All</button>
          <button type="button" class="btn" style="padding:4px 10px; font-size:0.75rem;" onclick="toggleVoiceTrainerPanel(false)">Close</button>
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
    renderTrainerPills();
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

  if (active && !tfTransferRecognizer && !tfInitPromise) {
    ensureTfSpeechRecognizer().catch(() => {});
  }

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
// TensorFlow.js Trainer & Live Listening Controls
// ============================================================================
let tfSelectedTarget = '_background_noise_';
let isTfLiveListening = false;
let isTfRecordingSample = false;
let lastTfMatchedLabel = null;
let lastTfWasBuffered = false;

function displayNameForLabel(lbl) {
  return lbl === '_background_noise_' ? 'Noise' : lbl;
}

function renderTrainerPills() {
  const grid = document.getElementById('tm-train-grid');
  if (!grid) return;
  const counts = getTfExampleCounts();

  grid.innerHTML = TRAINER_ALL_LABELS.map(lbl => {
    const count = counts[lbl] || 0;
    const isTarget = tfSelectedTarget === lbl;
    const bg = isTarget ? '#0284c7' : (count > 0 ? '#1e293b' : '#18181b');
    const border = isTarget ? '#38bdf8' : (count > 0 ? '#0284c7' : 'var(--border)');
    const spanStyle = (lbl === 'Go' || lbl === '_background_noise_') ? 'grid-column: span 3;' : '';
    const niceName = displayNameForLabel(lbl);
    return `<button type="button" onclick="selectTfTarget('${lbl}')" style="${spanStyle} padding:5px 2px; border-radius:5px; border:1px solid ${border}; background:${bg}; color:var(--text); font-size:0.78rem; font-weight:700; cursor:pointer;">${niceName} <span style="color:var(--accent); font-weight:400;">(${count})</span></button>`;
  }).join('');

  const niceSel = displayNameForLabel(tfSelectedTarget);
  const recBtn = document.getElementById('tm-rec-sample-btn');
  if (recBtn) {
    recBtn.textContent = isTfRecordingSample ? `Recording ${niceSel}...` : `Record "${niceSel}" (1s)`;
    recBtn.disabled = isTfRecordingSample;
  }

  const singleBtn = document.getElementById('tm-clear-single-btn');
  if (singleBtn) {
    singleBtn.textContent = `Clear ${niceSel}`;
    singleBtn.disabled = (counts[tfSelectedTarget] || 0) === 0 || isTfRecordingSample;
  }
}

async function toggleVoiceTrainerPanel(forceOpen = null) {
  const panel = document.getElementById('tm-trainer-panel');
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!panel) return;
  const shouldOpen = forceOpen !== null ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  if (shouldOpen) {
    if (isTfLiveListening) await stopTfLiveMic();
    if (fixBar) fixBar.classList.add('hidden');
    await ensureTfSpeechRecognizer();
    renderTrainerPills();
  }
}

function selectTfTarget(lbl) {
  tfSelectedTarget = lbl;
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--accent)';
    fb.textContent = lbl === '_background_noise_'
      ? 'Selected Noise — tap Record and stay quiet for 1 second.'
      : `Selected "${lbl}" — tap Record and say "${lbl}" clearly.`;
  }
}

async function recordTfExampleForTarget() {
  if (isTfRecordingSample) return;
  const fb = document.getElementById('tm-feedback');
  try {
    const rec = await ensureTfSpeechRecognizer();
    isTfRecordingSample = true;
    renderTrainerPills();
    const niceName = displayNameForLabel(tfSelectedTarget);
    if (fb) {
      fb.style.color = 'var(--accent)';
      fb.textContent = tfSelectedTarget === '_background_noise_'
        ? 'Capturing room noise...'
        : `Speak "${niceName}" now...`;
    }

    await rec.collectExample(tfSelectedTarget);
    isTfRecordingSample = false;

    const autoAdv = document.getElementById('tm-train-auto')?.checked;
    if (autoAdv) {
      const idx = TRAINER_ALL_LABELS.indexOf(tfSelectedTarget);
      tfSelectedTarget = TRAINER_ALL_LABELS[(idx + 1) % TRAINER_ALL_LABELS.length];
    }
    renderTrainerPills();

    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = `Recorded "${niceName}"! Remember to tap "Train & Save" when done.`;
    }
  } catch (err) {
    isTfRecordingSample = false;
    renderTrainerPills();
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Mic error during sample recording.'; }
  }
}

async function runTfModelTraining() {
  const fb = document.getElementById('tm-feedback');
  const trainBtn = document.getElementById('tm-train-model-btn');
  if (trainBtn) trainBtn.disabled = true;
  try {
    await trainAndSaveTfModel((ep, total, logs) => {
      if (fb) {
        fb.style.color = 'var(--accent)';
        const acc = logs && logs.acc !== undefined ? ` (${Math.round(logs.acc * 100)}% acc)` : '';
        fb.textContent = `Training neural net: epoch ${ep}/${total}${acc}...`;
      }
    });
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = 'Model trained & saved! Tap Mic to use live voice.';
    }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = err.message || 'Training failed.'; }
  } finally {
    if (trainBtn) trainBtn.disabled = false;
  }
}

async function clearSingleTfClass() {
  const rec = await ensureTfSpeechRecognizer();
  try {
    rec.clearExamples(tfSelectedTarget);
  } catch (e) {}
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--muted)';
    fb.textContent = `Cleared "${displayNameForLabel(tfSelectedTarget)}" examples.`;
  }
}

async function clearAllTfClasses() {
  await resetAllTfExamples();
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Cleared all training examples.'; }
}

function applyQuickVoiceCorrection(correctLabel) {
  const hadWrongMove = Boolean(lastTfMatchedLabel && lastTfMatchedLabel !== 'Go');
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';

  if (correctLabel === 'Go') {
    replaceLastVoiceMoveCleanly(lastTfWasBuffered, hadWrongMove, null);
    if (execMode === 'buffered') applyBufferedTurns();
  } else {
    const moves = parseMoveNotationString(correctLabel);
    const replacementMove = moves.length > 0 ? moves[0] : null;
    replaceLastVoiceMoveCleanly(lastTfWasBuffered, hadWrongMove, replacementMove);
  }

  lastTfMatchedLabel = null;
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (fixBar) fixBar.classList.add('hidden');
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--good)';
    fb.textContent = `Corrected to ${correctLabel}.`;
  }
}

function showQuickFixBar(matchedLabel) {
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!fixBar) return;

  const rows = ['a', 'u', 'i'];
  const gridHtml = rows.map(v => {
    const btns = TURN_CONSONANT_ORDER.map(({ c }) => {
      const syl = c + v;
      const isCur = syl === matchedLabel;
      const bg = isCur ? '#0284c7' : '#27272a';
      return `<button type="button" onclick="applyQuickVoiceCorrection('${syl}')" style="background:${bg}; color:var(--text); border:1px solid var(--border); border-radius:4px; padding:3px 0; font-size:0.74rem; font-weight:700; cursor:pointer;">${syl}</button>`;
    }).join('');
    return `<div style="display:grid; grid-template-columns: repeat(6, 1fr); gap:3px;">${btns}</div>`;
  }).join('');

  fixBar.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; color:var(--muted);">
      <span>Wrong? Tap the syllable you actually said:</span>
      <button type="button" onclick="document.getElementById('tm-quick-fix-bar').classList.add('hidden')" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:0.8rem;">✕</button>
    </div>
    ${gridHtml}
  `;
  fixBar.classList.remove('hidden');
}

async function toggleTfLiveMic() {
  if (isTfLiveListening) {
    await stopTfLiveMic();
    return;
  }
  const fb = document.getElementById('tm-feedback');
  try {
    const rec = await ensureTfSpeechRecognizer();
    if (!tfModelTrained) {
      await toggleVoiceTrainerPanel(true);
      if (fb) {
        fb.style.color = 'var(--accent)';
        fb.textContent = 'Record samples & tap "Train & Save" first!';
      }
      return;
    }

    const panel = document.getElementById('tm-trainer-panel');
    if (panel) panel.classList.add('hidden');

    const labels = rec.wordLabels();
    await rec.listen(result => {
      if (!isTurningMode()) return;
      const scores = result.scores;
      let bestIdx = 0;
      for (let i = 1; i < scores.length; i++) {
        if (scores[i] > scores[bestIdx]) bestIdx = i;
      }
      const bestLabel = labels[bestIdx];
      const bestProb = scores[bestIdx];
      if (bestLabel === '_background_noise_' || bestProb < 0.72) return;

      const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
      lastTfMatchedLabel = bestLabel;
      lastTfWasBuffered = execMode === 'buffered';

      if (bestLabel === 'Go') {
        if (execMode === 'buffered') applyBufferedTurns();
        if (fb) { fb.style.color = 'var(--good)'; fb.textContent = `Neural Match: Go (${Math.round(bestProb * 100)}%)`; }
        showQuickFixBar('Go');
        return;
      }

      const moves = parseMoveNotationString(bestLabel);
      if (moves.length > 0) {
        handleTurnModeInput(moves[0]);
        if (fb) {
          fb.style.color = 'var(--good)';
          fb.textContent = `Neural Match: ${bestLabel} (${Math.round(bestProb * 100)}%)`;
        }
        showQuickFixBar(bestLabel);
      }
    }, {
      includeSpectrogram: false,
      probabilityThreshold: 0.72,
      invokeCallbackOnNoiseAndUnknown: false,
      overlapFactor: 0.35
    });

    isTfLiveListening = true;
    const btn = document.getElementById('tm-mic-btn');
    if (btn) { btn.classList.add('listening'); btn.textContent = 'Stop'; }
    if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Neural Mic listening...'; }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = err.message || 'Could not start neural mic.'; }
  }
}

async function stopTfLiveMic() {
  if (tfTransferRecognizer && isTfLiveListening) {
    try { await tfTransferRecognizer.stopListening(); } catch (e) {}
  }
  isTfLiveListening = false;
  const btn = document.getElementById('tm-mic-btn');
  if (btn) { btn.classList.remove('listening'); btn.textContent = 'Mic'; }
}
