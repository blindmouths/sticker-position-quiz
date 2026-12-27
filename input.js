// Keyboard, Submission, and Phrase-Speed Voice Recognition
function buildQwertyKeyboard() {
  const rows = [
    ['Q','W','E','R','T','Y','U','I','O','P'],
    ['A','S','D','F','G','H','J','K','L',"'"],
    ['Z','X','C','V','B','N','M','⌫','Clear']
  ];
  rows.forEach((keys, idx) => {
    const container = document.getElementById(`row-${idx + 1}`);
    container.innerHTML = keys.map(k => {
      if (k === '⌫') return `<button type="button" class="btn" style="max-width:52px" onclick="backspaceInput()">⌫</button>`;
      if (k === 'Clear') return `<button type="button" class="btn" style="max-width:64px" onclick="clearInput()">Clear</button>`;
      return `<button type="button" class="btn" onclick="appendChar('${k.toLowerCase()}')">${k}</button>`;
    }).join('');
  });
}

function appendChar(ch) {
  const input = document.getElementById('answer-input');
  input.value += ch;
  focusInputIfDesktop();
}

function backspaceInput() {
  const input = document.getElementById('answer-input');
  input.value = input.value.slice(0, -1);
  focusInputIfDesktop();
}

function clearInput() {
  const input = document.getElementById('answer-input');
  input.value = '';
  focusInputIfDesktop();
}

document.getElementById('answer-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); submitGuess(); }
});

function normalizeWord(str) {
  return str.toLowerCase().trim().replace(/[^a-z]/g, '');
}

function matchesTarget(raw, mode, target) {
  if (mode === 'number') {
    const parsed = parseInt(raw.replace(/\D/g, ''), 10);
    return parsed === target.number;
  }
  const resolved = resolveSpokenWord(raw);
  return normalizeWord(resolved || raw) === normalizeWord(target.word);
}

function submitGuess(fromVoice = false) {
  if (turnLocked || requiredAnswers.length === 0 || isFindOnCubeMode()) return;
  const input = document.getElementById('answer-input');
  const raw = input.value.trim();
  if (!raw) return;

  const mode = document.getElementById('input-mode').value;
  const feedback = document.getElementById('feedback');

  let matchedIdx = -1;
  if (eitherOrderMode) {
    matchedIdx = requiredAnswers.findIndex(ans => matchesTarget(raw, mode, ans));
  } else if (matchesTarget(raw, mode, requiredAnswers[0])) {
    matchedIdx = 0;
  }

  if (matchedIdx !== -1) {
    const matched = requiredAnswers.splice(matchedIdx, 1)[0];
    completedTurnAnswers.push(matched);
    input.value = '';
    draw();

    if (requiredAnswers.length > 0) {
      feedback.style.color = 'var(--good)';
      feedback.textContent = `Got ${matched.kind}: ${matched.number} (${matched.word})!`;
      updatePromptLabel();
      focusInputIfDesktop();
    } else {
      turnLocked = true;
      completedCount++;
      updateStatusBar();
      feedback.style.color = 'var(--good)';
      const summary = completedTurnAnswers.map(a => `${a.number} (${a.word})`).join(' → ');
      feedback.textContent = `Correct! ${summary}`;
      setTimeout(startTurn, 750);
    }
  } else if (!fromVoice) {
    feedback.style.color = 'var(--bad)';
    feedback.textContent = `Not "${raw}" — try again!`;
    focusInputIfDesktop(true);
  }
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let wantContinuous = false;
let consumedTokensByResult = {};
let finalizedResults = {};

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onstart = () => {
    isListening = true;
    consumedTokensByResult = {};
    finalizedResults = {};
    const btn = document.getElementById('mic-btn');
    btn.classList.add('listening');
    btn.textContent = 'Stop';
  };

  recognition.onend = () => {
    isListening = false;
    const btn = document.getElementById('mic-btn');
    btn.classList.remove('listening');
    btn.textContent = 'Mic';
    if (wantContinuous && document.getElementById('voice-continuous').value === 'continuous') {
      try { recognition.start(); } catch (e) {}
    }
  };

  recognition.onresult = (event) => {
    if (turnLocked || requiredAnswers.length === 0 || isFindOnCubeMode()) return;
    const mode = document.getElementById('input-mode').value;
    const input = document.getElementById('answer-input');

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const consumedCount = consumedTokensByResult[i] || 0;

      for (let alt = 0; alt < res.length; alt++) {
        const transcript = res[alt].transcript.trim();
        const tokens = transcript.split(/\s+/).filter(Boolean);
        const unconsumed = tokens.slice(consumedCount);
        if (unconsumed.length === 0) continue;

        let localOffset = 0;
        while (localOffset < unconsumed.length && !turnLocked && requiredAnswers.length > 0) {
          const candidatesToMatch = eitherOrderMode ? requiredAnswers : [requiredAnswers[0]];
          let matchedThisStep = false;

          if (mode === 'number') {
            for (let span = Math.min(3, unconsumed.length - localOffset); span >= 1; span--) {
              const phrase = unconsumed.slice(localOffset, localOffset + span).join(' ');
              const num = parseSpokenNumber(phrase);
              const hit = num !== null && candidatesToMatch.find(t => t.number === num);
              if (hit) {
                consumedTokensByResult[i] = consumedCount + localOffset + span;
                localOffset += span;
                input.value = String(num);
                submitGuess(true);
                matchedThisStep = true;
                break;
              }
            }
          } else {
            const word = unconsumed[localOffset];
            const resolved = resolveSpokenWord(word);
            const hit = resolved && candidatesToMatch.find(t => normalizeWord(t.word) === normalizeWord(resolved));
            if (hit) {
              consumedTokensByResult[i] = consumedCount + localOffset + 1;
              localOffset += 1;
              input.value = hit.word;
              submitGuess(true);
              matchedThisStep = true;
            }
          }

          if (!matchedThisStep) break;
        }

        if (turnLocked) {
          if (document.getElementById('voice-continuous').value === 'single') {
            wantContinuous = false;
            try { recognition.stop(); } catch (e) {}
          }
          return;
        }
      }

      const primaryTokens = res[0].transcript.trim().split(/\s+/).filter(Boolean);
      const remaining = primaryTokens.slice(consumedTokensByResult[i] || 0);

      if (remaining.length > 0 && !turnLocked && requiredAnswers.length > 0) {
        const leftoverText = remaining.join(' ');
        if (mode === 'number') {
          const parsed = parseSpokenNumber(leftoverText);
          input.value = parsed !== null ? String(parsed) : leftoverText;
        } else {
          const resolved = resolveSpokenWord(remaining[0]);
          input.value = resolved || leftoverText.toLowerCase();
        }

        if (res.isFinal && !finalizedResults[i]) {
          finalizedResults[i] = true;
          submitGuess(false);
          if (document.getElementById('voice-continuous').value === 'single') {
            wantContinuous = false;
            try { recognition.stop(); } catch (e) {}
          }
        }
      } else if (res.isFinal) {
        finalizedResults[i] = true;
      }
    }
  };
}

function toggleVoice() {
  if (!recognition) {
    document.getElementById('feedback').style.color = 'var(--bad)';
    document.getElementById('feedback').textContent = 'Voice input is not supported in this browser.';
    return;
  }
  if (isListening || wantContinuous) {
    wantContinuous = false;
    recognition.stop();
  } else {
    wantContinuous = document.getElementById('voice-continuous').value === 'continuous';
    recognition.start();
  }
}

function parseSpokenNumber(text) {
  const directDigits = text.replace(/[^0-9]/g, '');
  if (directDigits.length > 0) return parseInt(directDigits, 10);

  const small = {
    zero:0, one:1, two:2, to:2, too:2, three:3, four:4, for:4, five:5,
    six:6, seven:7, eight:8, ate:8, nine:9, ten:10, eleven:11, twelve:12,
    thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17,
    eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50,
    sixty:60, seventy:70, eighty:80, ninety:90
  };
  const words = text.toLowerCase().replace(/-/g, ' ').split(/\s+/);
  let total = 0, current = 0, found = false;
  for (const w of words) {
    if (w in small) { current += small[w]; found = true; }
    else if (w === 'hundred') { current = (current || 1) * 100; found = true; }
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; found = true; }
  }
  return found ? total + current : null;
}
