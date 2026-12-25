// 1. Prime & Color Definitions
const FACES = [
  { idx: 0, name: 'Red',    prime: 3,  rgb: '185, 0, 0',     normal: [ 1,  0,  0], u: [ 0,  0, -1], v: [ 0,  1,  0] },
  { idx: 1, name: 'Orange', prime: 11, rgb: '255, 89, 0',    normal: [-1,  0,  0], u: [ 0,  0,  1], v: [ 0,  1,  0] },
  { idx: 2, name: 'White',  prime: 2,  rgb: '255, 255, 255', normal: [ 0,  1,  0], u: [ 1,  0,  0], v: [ 0,  0, -1] },
  { idx: 3, name: 'Yellow', prime: 13, rgb: '255, 213, 0',   normal: [ 0, -1,  0], u: [ 1,  0,  0], v: [ 0,  0,  1] },
  { idx: 4, name: 'Green',  prime: 7,  rgb: '0, 155, 72',    normal: [ 0,  0,  1], u: [ 1,  0,  0], v: [ 0,  1,  0] },
  { idx: 5, name: 'Blue',   prime: 5,  rgb: '0, 69, 173',    normal: [ 0,  0, -1], u: [-1,  0,  0], v: [ 0,  1,  0] }
];

const MNEMONICS = {
  60: "towrs", 84: "new", 220: "fight", 308: "vicissitude",
  90: "bowre", 126: "god", 150: "space", 294: "fear",
  1210: "chain'd", 550: "alone", 1694: "babel", 1078: "mercie",
  585: "appetite", 819: "starrs", 2535: "clouds", 975: "satan",
  3549: "metropolis", 1911: "almightie", 7865: "harmonie", 9295: "attempt",
  3575: "center", 11011: "powers", 13013: "fruit", 7007: "secret",
  12: "tree", 20: "summons", 28: "insatiate", 44: "furious",
  18: "seed", 45: "earth", 63: "hand", 117: "spirit",
  50: "murmuring", 75: "meaning", 275: "motion", 325: "orbs",
  98: "disobedience", 147: "perdition", 539: "cool", 637: "conquest",
  242: "debate", 605: "sweet", 847: "toucht", 1573: "man",
  507: "hope", 845: "bloom", 1183: "pale", 1859: "wrauth"
};

const VOICE_ALIASES = {
  towers: "towrs", tower: "towrs",
  bower: "bowre", bowers: "bowre", bauer: "bowre",
  wrath: "wrauth",
  mercy: "mercie",
  stars: "starrs", star: "starrs",
  harmony: "harmonie",
  almighty: "almightie",
  chained: "chaind", chain: "chaind",
  touched: "toucht", touch: "toucht",
  pail: "pale", suite: "sweet",
  knew: "new", gnu: "new",
  men: "man",
  serious: "furious",
  centre: "center", orb: "orbs",
  cloud: "clouds", power: "powers",
  trees: "tree",
  seeds: "seed", hands: "hand",
  summon: "summons",
  insatiable: "insatiate", insatiat: "insatiate", insatiet: "insatiate",
  insatiated: "insatiate", insatiates: "insatiate", initiate: "insatiate",
  babels: "babel", babble: "babel"
};

const NORM_WORD_TO_REAL = {};
for (const w of Object.values(MNEMONICS)) {
  NORM_WORD_TO_REAL[w.toLowerCase().replace(/[^a-z]/g, '')] = w;
}

function resolveSpokenWord(rawStr) {
  const cleaned = rawStr.toLowerCase().trim().replace(/[^a-z]/g, '');
  const canonical = VOICE_ALIASES[cleaned] || cleaned;
  return NORM_WORD_TO_REAL[canonical] || null;
}

const ALL_24_ORIENTATIONS = [];
for (let t = 0; t < 6; t++) {
  for (let f = 0; f < 6; f++) {
    if (t !== f && Math.floor(t / 2) !== Math.floor(f / 2)) {
      ALL_24_ORIENTATIONS.push([t, f]);
    }
  }
}

// 2. Build all 54 Sticker Slots
const STICKERS = [];
for (let f = 0; f < 6; f++) {
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) {
      const face = FACES[f];
      const pos = [
        face.normal[0] + col * face.u[0] + row * face.v[0],
        face.normal[1] + col * face.u[1] + row * face.v[1],
        face.normal[2] + col * face.u[2] + row * face.v[2]
      ];
      const nonZero = Math.abs(pos[0]) + Math.abs(pos[1]) + Math.abs(pos[2]);
      const type = nonZero === 1 ? 'center' : (nonZero === 2 ? 'edge' : 'corner');

      const pieceFaces = [];
      if (pos[0] ===  1) pieceFaces.push(0);
      if (pos[0] === -1) pieceFaces.push(1);
      if (pos[1] ===  1) pieceFaces.push(2);
      if (pos[1] === -1) pieceFaces.push(3);
      if (pos[2] ===  1) pieceFaces.push(4);
      if (pos[2] === -1) pieceFaces.push(5);

      let number = null;
      let word = null;
      if (type !== 'center') {
        const pieceProd = pieceFaces.reduce((acc, idx) => acc * FACES[idx].prime, 1);
        number = pieceProd * face.prime;
        word = MNEMONICS[number];
      }

      STICKERS.push({ id: `${f}_${row}_${col}`, faceIdx: f, row, col, pos, type, number, word });
    }
  }
}

// 3. Scramble Engine
let currentColors = STICKERS.map(s => s.faceIdx);

function resetCubeColors() {
  currentColors = STICKERS.map(s => s.faceIdx);
}

function applyQuarterTurn(axis, layerSign) {
  const nextColors = [...currentColors];
  for (let i = 0; i < 54; i++) {
    const s = STICKERS[i];
    if (s.pos[axis] !== layerSign) continue;

    let [x, y, z] = s.pos;
    let [nx, ny, nz] = FACES[s.faceIdx].normal;

    function rotVec([vx, vy, vz]) {
      if (axis === 0) return [vx, -vz, vy];
      if (axis === 1) return [vz, vy, -vx];
      return [-vy, vx, vz];
    }

    const [rx, ry, rz] = rotVec([x, y, z]);
    const [rnx, rny, rnz] = rotVec([nx, ny, nz]);
    const targetFace = rnx === 1 ? 0 : rnx === -1 ? 1 : rny === 1 ? 2 : rny === -1 ? 3 : rnz === 1 ? 4 : 5;

    const destIdx = STICKERS.findIndex(d =>
      d.faceIdx === targetFace && d.pos[0] === rx && d.pos[1] === ry && d.pos[2] === rz
    );
    nextColors[destIdx] = currentColors[i];
  }
  currentColors = nextColors;
}

function scrambleCube() {
  resetCubeColors();
  const axes = [0, 1, 2];
  const layers = [-1, 1];
  let lastAxis = -1;
  for (let m = 0; m < 25; m++) {
    let axis = axes[Math.floor(Math.random() * 3)];
    if (axis === lastAxis) axis = (axis + 1) % 3;
    lastAxis = axis;
    const layer = layers[Math.floor(Math.random() * 2)];
    const turns = 1 + Math.floor(Math.random() * 3);
    for (let t = 0; t < turns; t++) applyQuarterTurn(axis, layer);
  }
}

function getActualStickerData(slotIdx) {
  const slot = STICKERS[slotIdx];
  const siblingIndices = STICKERS
    .map((s, idx) => ({ s, idx }))
    .filter(item => item.s.pos[0] === slot.pos[0] && item.s.pos[1] === slot.pos[1] && item.s.pos[2] === slot.pos[2])
    .map(item => item.idx);

  const pieceProd = siblingIndices.reduce((acc, idx) => acc * FACES[currentColors[idx]].prime, 1);
  const stickerPrime = FACES[currentColors[slotIdx]].prime;
  const number = pieceProd * stickerPrime;
  return { number, word: MNEMONICS[number] };
}
