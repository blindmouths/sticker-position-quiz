// Turn Notation Engine, Sequence Tracer & Smooth Turn Animator
// White=T(2), Yellow=L(13), Blue=B(5), Green=G(7), Red=R(3), Orange=J(11)
const PRIME_TO_TURN_CONSONANT = { 2: 'T', 13: 'L', 5: 'B', 7: 'G', 3: 'R', 11: 'J' };
const TURN_VOWELS = [
  { v: 'a', turns: 1 }, // CW quarter turn
  { v: 'i', turns: 3 }, // CCW quarter turn
  { v: 'u', turns: 2 }  // Half turn
];

function isTraceMode() {
  const el = document.getElementById('quiz-mode');
  return el && el.value === 'trace';
}

function getSticker3DCoords(s) {
  const face = FACES[s.faceIdx];
  const step = 2 / 3;
  const cu = s.col * step;
  const cv = s.row * step;
  const pos = [
    face.normal[0] + cu * face.u[0] + cv * face.v[0],
    face.normal[1] + cu * face.u[1] + cv * face.v[1],
    face.normal[2] + cu * face.u[2] + cv * face.v[2]
  ];
  return { pos, normal: face.normal };
}

function generateTurnSequence(minLen, maxLen) {
  const lo = Math.max(1, parseInt(minLen, 10) || 1);
  const hi = Math.max(lo, parseInt(maxLen, 10) || lo);
  const length = lo + Math.floor(Math.random() * (hi - lo + 1));

  const seq = [];
  for (let i = 0; i < length; i++) {
    const validFaces = [0, 1, 2, 3, 4, 5].filter(f => {
      if (seq.length >= 1 && seq[seq.length - 1].faceIdx === f) return false;
      if (seq.length >= 2) {
        const prev1 = seq[seq.length - 1].faceIdx;
        const prev2 = seq[seq.length - 2].faceIdx;
        if (Math.floor(prev1 / 2) === Math.floor(f / 2) && prev2 === f) return false;
      }
      return true;
    });

    const faceIdx = validFaces[Math.floor(Math.random() * validFaces.length)];
    const turnObj = TURN_VOWELS[Math.floor(Math.random() * TURN_VOWELS.length)];
    const consonant = PRIME_TO_TURN_CONSONANT[FACES[faceIdx].prime];
    seq.push({ faceIdx, turns: turnObj.turns, syllable: consonant + turnObj.v });
  }
  return seq;
}

function rotateVectorCWOnFace(p, face) {
  const { normal: n, u, v } = face;
  const dn = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
  const du = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
  const dv = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  const newU = dv;
  const newV = -du;
  return [
    dn * n[0] + newU * u[0] + newV * v[0],
    dn * n[1] + newU * u[1] + newV * v[1],
    dn * n[2] + newU * u[2] + newV * v[2]
  ];
}

function applyMoveToMapping(mapping, faceIdx, quarterTurns) {
  const next = [...mapping];
  const face = FACES[faceIdx];
  const n = face.normal;
  const coords = STICKERS.map(getSticker3DCoords);

  for (let t = 0; t < quarterTurns; t++) {
    const stepCopy = [...next];
    for (let idx = 0; idx < 54; idx++) {
      const s = STICKERS[idx];
      if (s.type === 'center') continue;
      const { pos, normal } = coords[idx];
      const dot = pos[0] * n[0] + pos[1] * n[1] + pos[2] * n[2];
      if (dot < 0.5) continue;

      const rotPos = rotateVectorCWOnFace(pos, face);
      const rotNorm = rotateVectorCWOnFace(normal, face);

      const destIdx = STICKERS.findIndex((d, dIdx) => {
        if (d.type !== s.type) return false;
        const dc = coords[dIdx];
        return (
          Math.abs(dc.pos[0] - rotPos[0]) < 0.1 &&
          Math.abs(dc.pos[1] - rotPos[1]) < 0.1 &&
          Math.abs(dc.pos[2] - rotPos[2]) < 0.1 &&
          Math.abs(dc.normal[0] - rotNorm[0]) < 0.1 &&
          Math.abs(dc.normal[1] - rotNorm[1]) < 0.1 &&
          Math.abs(dc.normal[2] - rotNorm[2]) < 0.1
        );
      });
      if (destIdx !== -1) next[destIdx] = stepCopy[idx];
    }
  }
  return next;
}

let traceState = {
  active: false,
  sequence: [],
  stepColors: [],
  stepPositions: [],
  reviewing: false,
  viewStep: 0
};

// Active 3D layer turn animation state
window.activeTurnAnim = null;
let turnAnimRafId = null;

function cancelTurnAnimation() {
  if (turnAnimRafId) {
    cancelAnimationFrame(turnAnimRafId);
    turnAnimRafId = null;
  }
  window.activeTurnAnim = null;
}

function buildTraceHistory(startSlots, baseColors, sequence) {
  cancelTurnAnimation();
  let slotOccupant = Array.from({ length: 54 }, (_, i) => i);
  let colors = [...baseColors];

  const stepColors = [[...colors]];
  const stepPositions = [[...startSlots]];

  for (const move of sequence) {
    slotOccupant = applyMoveToMapping(slotOccupant, move.faceIdx, move.turns);
    colors = applyMoveToMapping(colors, move.faceIdx, move.turns);
    stepColors.push([...colors]);
    stepPositions.push(startSlots.map(origSlot => slotOccupant.indexOf(origSlot)));
  }

  traceState = { active: true, sequence, stepColors, stepPositions, reviewing: false, viewStep: 0 };
}

function getTraceCueModes() {
  const showHighlight = document.getElementById('trace-cue-highlight')?.value !== 'off';
  const textMode = document.getElementById('trace-cue-text')?.value || 'both';
  return { showHighlight, textMode };
}

function formatTraceStickerLabel(slotIdx, textMode) {
  const s = STICKERS[slotIdx];
  if (textMode === 'number') return String(s.number);
  if (textMode === 'word') return s.word;
  if (textMode === 'both') return `${s.number} (${s.word})`;
  return '';
}

function getTraceCueSummaryForStep(stepIdx) {
  const { textMode } = getTraceCueModes();
  const slots = traceState.stepPositions[stepIdx] || [];
  if (textMode === 'none') return '';

  const sameType = slots.length === 2 && STICKERS[slots[0]].type === STICKERS[slots[1]].type;
  return slots.map((slotIdx, i) => {
    const label = formatTraceStickerLabel(slotIdx, textMode);
    return sameType ? `#${i + 1}: ${label}` : label;
  }).join('   |   ');
}

function animateSingleStep(fromStep, toStep) {
  cancelTurnAnimation();
  const isForward = toStep > fromStep;
  const move = isForward ? traceState.sequence[fromStep] : traceState.sequence[toStep];
  const dir = isForward ? 1 : -1;
  const quarterAngle = move.turns === 2 ? Math.PI : (move.turns === 1 ? Math.PI / 2 : -Math.PI / 2);
  const targetAngle = dir * quarterAngle;

  // Render starting from `fromStep` colors and highlight positions while rotating the layer
  currentColors = [...traceState.stepColors[fromStep]];
  traceState.viewStep = toStep;
  renderTraceReviewBar();

  const duration = move.turns === 2 ? 360 : 270;
  const startTime = performance.now();

  function tick(now) {
    const rawT = Math.min(1, (now - startTime) / duration);
    // Smooth cubic ease-in-out
    const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    if (rawT < 1) {
      window.activeTurnAnim = {
        faceIdx: move.faceIdx,
        angleCW: targetAngle * eased,
        sourceStep: fromStep
      };
      draw();
      turnAnimRafId = requestAnimationFrame(tick);
    } else {
      window.activeTurnAnim = null;
      turnAnimRafId = null;
      currentColors = [...traceState.stepColors[toStep]];
      draw();
    }
  }

  turnAnimRafId = requestAnimationFrame(tick);
}

function setTraceReviewStep(newStep, allowAnimate = true) {
  if (!traceState.active) return;
  const maxStep = traceState.sequence.length;
  const clamped = Math.max(0, Math.min(maxStep, newStep));
  const prevStep = traceState.viewStep;
  const animEnabled = document.getElementById('trace-turn-anim')?.value !== 'off';

  if (allowAnimate && animEnabled && Math.abs(clamped - prevStep) === 1) {
    animateSingleStep(prevStep, clamped);
    return;
  }

  cancelTurnAnimation();
  traceState.viewStep = clamped;
  currentColors = [...traceState.stepColors[clamped]];
  renderTraceReviewBar();
  draw();
}

function enterTraceReviewMode(startAtStep, animateFromZero = false) {
  traceState.reviewing = true;
  if (animateFromZero && startAtStep === 1) {
    traceState.viewStep = 0;
    setTraceReviewStep(1, true);
  } else {
    setTraceReviewStep(startAtStep, false);
  }
}

function renderTraceReviewBar() {
  const bar = document.getElementById('trace-review-bar');
  if (!bar) return;
  if (!isTraceMode() || !traceState.active || !traceState.reviewing) {
    bar.classList.add('hidden');
    return;
  }

  bar.classList.remove('hidden');
  const step = traceState.viewStep;
  const total = traceState.sequence.length;

  const pillsHtml = traceState.sequence.map((m, idx) => {
    const done = idx < step;
    const isCurrent = idx === step - 1;
    const bg = isCurrent ? '#0284c7' : (done ? '#27272a' : '#18181b');
    const col = isCurrent ? '#ffffff' : (done ? '#e4e4e7' : '#71717a');
    return `<button type="button" onclick="setTraceReviewStep(${idx + 1})" style="padding:3px 6px; border-radius:4px; border:1px solid var(--border); background:${bg}; color:${col}; font-weight:700; font-size:0.82rem; cursor:pointer;">${m.syllable}</button>`;
  }).join('');

  const cueText = getTraceCueSummaryForStep(step);
  const stepDesc = step === 0
    ? 'Start Position'
    : `After Turn ${step} of ${total} (${traceState.sequence[step - 1].syllable})`;

  bar.innerHTML = `
    <div style="font-size:0.82rem; color:var(--muted); margin-bottom:4px;">${stepDesc}</div>
    <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:4px; margin-bottom:6px;">
      <button type="button" onclick="setTraceReviewStep(0)" style="padding:3px 7px; border-radius:4px; border:1px solid var(--border); background:${step === 0 ? '#0284c7' : '#18181b'}; color:${step === 0 ? '#fff' : '#a1a1aa'}; font-size:0.78rem; font-weight:600; cursor:pointer;">Start</button>
      ${pillsHtml}
    </div>
    ${cueText ? `<div style="font-size:0.95rem; font-weight:700; color:var(--accent); margin-bottom:8px;">${cueText}</div>` : ''}
    <div style="display:flex; justify-content:center; gap:8px;">
      <button type="button" class="btn" style="padding:6px 12px; font-size:0.84rem;" onclick="setTraceReviewStep(${step - 1})" ${step === 0 ? 'disabled' : ''}>← Prev</button>
      <button type="button" class="btn" style="padding:6px 12px; font-size:0.84rem;" onclick="setTraceReviewStep(${step + 1})" ${step === total ? 'disabled' : ''}>Next Turn →</button>
      <button type="button" class="btn btn-primary" style="padding:6px 14px; font-size:0.84rem;" onclick="startTurn()">Next Puzzle</button>
    </div>
  `;
}
