const fs = require('node:fs');
const path = require('node:path');

const faces = 'URFDLB';
const solved = [...faces].map(face => face.repeat(9)).join('');
const notation = Array.from({length: 18}, (_, i) =>
  faces[Math.floor(i / 3)] + ['', '2', "'"][i % 3]);
const inverse = move => move - move % 3 + 2 - move % 3;
const opposite = face => (face + 3) % 6;

// Positions and outward normals in a right-handed coordinate system.
const stickers = [];
for (let face = 0; face < 6; face++) {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const a = col - 1, b = 1 - row;
      stickers.push([
        [a, 1, -b, 0, 1, 0],
        [1, b, -a, 1, 0, 0],
        [a, b, 1, 0, 0, 1],
        [a, -1, b, 0, -1, 0],
        [-1, b, a, -1, 0, 0],
        [-a, b, -1, 0, 0, -1],
      ][face]);
    }
  }
}
const stickerIndex = new Map(stickers.map((s, i) => [s.join(), i]));
const normals = stickers.filter((_, i) => i % 9 === 4).map(s => s.slice(3));
function quarter(v, n) {
  const [x, y, z] = v, [a, b, c] = n;
  const dot = x*a + y*b + z*c;
  return [a*dot + y*c - z*b, b*dot + z*a - x*c, c*dot + x*b - y*a];
}
const turns = normals.map(n => stickers.map((s, i) => {
  const p = s.slice(0, 3);
  if (p[0]*n[0] + p[1]*n[1] + p[2]*n[2] !== 1) return i;
  return stickerIndex.get([...quarter(p, n), ...quarter(s.slice(3), n)].join());
}));
function turnFacelets(cube, move) {
  for (let repeat = 0; repeat <= move % 3; repeat++) {
    const next = [];
    turns[Math.floor(move / 3)].forEach((to, from) => { next[to] = cube[from]; });
    cube = next.join('');
  }
  return cube;
}

const corners = ['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edges = ['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
function pieceStickers(pieces) {
  return pieces.map(piece => {
    const ns = [...piece].map(f => normals[faces.indexOf(f)]);
    const p = ns.reduce((a, b) => a.map((v, i) => v + b[i]), [0,0,0]);
    return ns.map(n => stickerIndex.get([...p, ...n].join()));
  });
}
const cornerStickers = pieceStickers(corners);
const edgeStickers = pieceStickers(edges);
function decodePieces(cube, pieces, slots) {
  const p = [], o = [];
  for (const slot of slots) {
    const colors = slot.map(i => cube[i]);
    let found = false;
    for (let piece = 0; piece < pieces.length && !found; piece++) {
      for (let shift = 0; shift < slot.length; shift++) {
        if (colors.every((c, i) => c === pieces[piece][(i + slot.length - shift) % slot.length])) {
          p.push(piece);
          o.push(shift);
          found = true;
          break;
        }
      }
    }
    if (!found) throw new Error('Unrecognized cubie');
  }
  if (new Set(p).size !== p.length) throw new Error('Duplicate cubie');
  return [p, o];
}
function decode(cube) {
  if (cube.length !== 54 || [...faces].some((f, i) => cube[9*i + 4] !== f))
    throw new Error('Expected 54 facelets with URFDLB centers');
  const [cp, co] = decodePieces(cube, corners, cornerStickers);
  const [ep, eo] = decodePieces(cube, edges, edgeStickers);
  const parity = p => p.reduce((n, v, i) => n + p.slice(i+1).filter(w => w < v).length, 0) % 2;
  if (co.reduce((a,b) => a+b, 0) % 3 || eo.reduce((a,b) => a+b, 0) % 2 || parity(cp) !== parity(ep))
    throw new Error('Unreachable cube');
  return {cp, co, ep, eo};
}
const moves = notation.map((_, m) => decode(turnFacelets(solved, m)));

// Relabel both stickers and colors under the proper rotation (x,y,z) -> (y,z,x).
const spin = ([x,y,z]) => [y,z,x];
const rotateTo = stickers.map(s => stickerIndex.get([...spin(s), ...spin(s.slice(3))].join()));
const rotateColor = normals.map(n => normals.findIndex(k => k.join() === spin(n).join()));
function rotate(cube) {
  const out = [];
  rotateTo.forEach((to, from) => { out[to] = faces[rotateColor[faces.indexOf(cube[from])]]; });
  return out.join('');
}
function invertCube({cp, co, ep, eo}) {
  const out = {cp: [], co: [], ep: [], eo: []};
  cp.forEach((p,i) => { out.cp[p] = i; out.co[p] = (3 - co[i]) % 3; });
  ep.forEach((p,i) => { out.ep[p] = i; out.eo[p] = eo[i]; });
  return out;
}

function orientationRank(o, base) {
  let rank = 0;
  for (let i = 0; i < o.length - 1; i++) rank = rank * base + o[i];
  return rank;
}
function orientationUnrank(rank, n, base) {
  const o = Array(n);
  let sum = 0;
  for (let i = n - 2; i >= 0; i--) {
    o[i] = rank % base;
    sum += o[i];
    rank = Math.floor(rank / base);
  }
  o[n-1] = (base - sum % base) % base;
  return o;
}
const factorial = [1,1,2,6,24,120,720,5040,40320];
function permutationRank(p) {
  let rank = 0, used = 0;
  for (let i = 0; i < p.length; i++) {
    let v = p[i], smaller = used & ((1 << v) - 1);
    while (smaller) { smaller &= smaller - 1; v--; }
    rank = rank * (p.length - i) + v;
    used |= 1 << p[i];
  }
  return rank;
}
function permutationUnrank(rank, n, offset) {
  const left = Array.from({length: n}, (_, i) => i + offset);
  return Array.from({length: n}, (_, i) => {
    const block = factorial[n - i - 1];
    const [value] = left.splice(Math.floor(rank / block), 1);
    rank %= block;
    return value;
  });
}
const sliceMasks = [];
const sliceRanks = new Int16Array(4096);
for (let a = 0; a < 9; a++) for (let b = a+1; b < 10; b++)
  for (let c = b+1; c < 11; c++) for (let d = c+1; d < 12; d++)
    sliceMasks.push((1<<a) | (1<<b) | (1<<c) | (1<<d));
sliceMasks.reverse();
sliceMasks.forEach((mask, i) => { sliceRanks[mask] = i; });

const restricted = [0,1,2,4,7,9,10,11,13,16];
const preservesSlice = notation.map((_, m) => restricted.includes(m));
const nextMoves = (set, canonical) => Array.from({length: 7}, (_, prev) =>
  set.filter(m => {
    const f = Math.floor(m / 3);
    return f !== prev && (!canonical || opposite(f) !== prev || f > prev);
  }));
const nextFull = nextMoves(notation.map((_, m) => m), true);
// Across the split either opposite-face order is allowed. Within phase two,
// duplicates are removed after the first move.
const nextRestricted = nextMoves(restricted, true);
const nextBoundary = nextMoves(restricted, false);

function makeTable(size, moveSet, getRow) {
  const table = new Uint16Array(size * 18);
  for (let state = 0; state < size; state++) {
    const transition = getRow(state);
    for (const m of moveSet) table[18*state + m] = transition(moves[m]);
  }
  return table;
}
function orientationTable(size, n, base, perm, ori) {
  return makeTable(size, notation.map((_, i) => i), state => {
    const o = orientationUnrank(state, n, base);
    return move => orientationRank(move[perm].map((p,i) => (o[p] + move[ori][i]) % base), base);
  });
}
function permutationTable(n, offset, prop) {
  return makeTable(factorial[n], restricted, rank => {
    const pieces = permutationUnrank(rank, n, offset);
    return move => permutationRank(move[prop].slice(offset, offset+n).map(p => pieces[p-offset]-offset));
  });
}
function distances(a, b, bSize, moveSet) {
  const count = a.length / 18 * bSize;
  const distance = new Uint8Array(count).fill(255);
  const queue = new Uint32Array(count);
  distance[0] = 0;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const state = queue[head];
    const aFrom = Math.floor(state / bSize) * 18;
    const bFrom = (state % bSize) * 18;
    const depth = distance[state] + 1;
    for (const m of moveSet) {
      const to = a[aFrom + m]*bSize + b[bFrom + m];
      if (distance[to] !== 255) continue;
      distance[to] = depth;
      queue[tail++] = to;
    }
  }
  return distance;
}
// Track the orientations of the four distinguished slice edges in slot
// order, in addition to the set of slots they occupy.
function orientedSliceTable(slice) {
  const table = new Uint16Array(495 * 16 * 18);
  for (let s = 0; s < 495; s++) {
    const slots = Array.from({length: 12}, (_, i) => i)
      .filter(i => sliceMasks[s] & (1 << i));
    for (let m = 0; m < 18; m++) {
      const to = slice[18*s+m];
      const src = moves[m].ep.map((v, i) => [slots.indexOf(v), moves[m].eo[i]])
        .filter(([i]) => i >= 0);
      for (let bits = 0; bits < 16; bits++) {
        let next = 0;
        src.forEach(([i, flip], j) => { next |= (((bits >> i) & 1) ^ flip) << j; });
        table[18*(s*16+bits)+m] = to*16+next;
      }
    }
  }
  return table;
}
function partitionTable(prop) {
  const masks = Array.from({length: 256}, (_, i) => i)
    .filter(mask => mask.toString(2).replace(/0/g, '').length === 4);
  const ranks = new Int16Array(256);
  masks.forEach((mask, i) => { ranks[mask] = i; });
  const groups = new Uint8Array(40320);
  for (let rank = 0; rank < groups.length; rank++) {
    let mask = 0;
    permutationUnrank(rank, 8, 0).forEach((piece, slot) => {
      if (piece < 4) mask |= 1 << slot;
    });
    groups[rank] = ranks[mask];
  }
  const table = makeTable(masks.length, restricted, state => move => {
    let mask = 0;
    for (let i = 0; i < 8; i++) mask |= ((masks[state] >> move[prop][i]) & 1) << i;
    return ranks[mask];
  });
  return {table, groups};
}
// A sphere in the restricted subgroup, storing an exact distance and one
// descending move per state. Encode all three permutations without loss.
function restrictedSphere(cp, ep, sp, radius) {
  const capacity = 1 << 20;
  const keys = new Float64Array(capacity);
  const values = new Uint8Array(capacity);
  const queue = new Float64Array(capacity >>> 1);
  const pairSize = 40320 * 24;
  const encode = (c,e,s) => c * pairSize + e * 24 + s;
  function slot(key) {
    let h = Math.imul(key | 0, 0x9e3779b1) ^ Math.imul(Math.floor(key / 4294967296), 0x85ebca77);
    h ^= h >>> 16;
    let n = h & (capacity - 1);
    while (keys[n] && keys[n] !== key + 1) n = (n + 1) & (capacity - 1);
    return n;
  }
  keys[0] = 1;
  values[0] = 1;
  let length = 1;
  for (let head = 0; head < length; head++) {
    const key = queue[head];
    const depth = values[slot(key)] >>> 4;
    if (depth === radius) break;
    const c = Math.floor(key / pairSize);
    const e = Math.floor(key / 24) % 40320;
    const s = key % 24;
    for (let i = 0; i < restricted.length; i++) {
      const m = restricted[i];
      const to = encode(cp[18*c+m], ep[18*e+m], sp[18*s+m]);
      const at = slot(to);
      if (keys[at]) continue;
      if (length === queue.length) throw Error('Restricted sphere exceeded its capacity');
      keys[at] = to + 1;
      values[at] = ((depth + 1) << 4) | (restricted.indexOf(inverse(m)) + 1);
      queue[length++] = to;
    }
  }
  const find = (c,e,s) => values[slot(encode(c,e,s))];
  return {find, radius, length};
}
function buildTables(stronger = false, partitions = true) {
  const all = notation.map((_, i) => i);
  const twist = orientationTable(2187, 8, 3, 'cp', 'co');
  const flip = orientationTable(2048, 12, 2, 'ep', 'eo');
  const slice = makeTable(495, all, state => move => {
    let mask = 0;
    for (let i = 0; i < 12; i++) mask |= ((sliceMasks[state] >> move.ep[i]) & 1) << i;
    return sliceRanks[mask];
  });
  const cp = permutationTable(8, 0, 'cp');
  const ep = permutationTable(8, 0, 'ep');
  const sp = permutationTable(4, 8, 'ep');
  const orientedSlice = stronger ? orientedSliceTable(slice) : null;
  const edgeGroups = partitions ? partitionTable('ep') : null;
  const cornerGroups = partitions ? partitionTable('cp') : null;
  return {
    twist, flip, slice, cp, ep, sp,
    twistSlice: distances(twist, slice, 495, all),
    flipSlice: distances(flip, slice, 495, all),
    twistFlip: distances(twist, flip, 2048, all),
    cornerSlice: distances(cp, sp, 24, restricted),
    edgeSlice: distances(ep, sp, 24, restricted),
    cornerEdgeGroup: partitions ? distances(cp, edgeGroups.table, 70, restricted) : null,
    edgeCornerGroup: partitions ? distances(ep, cornerGroups.table, 70, restricted) : null,
    sphere: restrictedSphere(cp, ep, sp, 6),
    edgeGroup: edgeGroups?.groups,
    cornerGroup: cornerGroups?.groups,
    twistOrientedSlice: stronger ? distances(twist, orientedSlice, 7920, all) : null,
    sliceOrientation: stronger ? sliceMasks.map(mask =>
      Uint8Array.from({length: 2048}, (_, rank) => {
        const o = orientationUnrank(rank, 12, 2);
        let bit = 0, packed = 0;
        for (let i = 0; i < 12; i++) if (mask & (1 << i)) packed |= o[i] << bit++;
        return packed;
      })) : null,
  };
}

function apply(cube, move, out) {
  const x = moves[move];
  for (let i = 0; i < 8; i++) {
    out.cp[i] = cube.cp[x.cp[i]];
    out.co[i] = (cube.co[x.cp[i]] + x.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    out.ep[i] = cube.ep[x.ep[i]];
    out.eo[i] = cube.eo[x.ep[i]] ^ x.eo[i];
  }
}
function coordinates(cube) {
  let mask = 0;
  cube.ep.forEach((v, i) => { if (v >= 8) mask |= 1 << i; });
  return [orientationRank(cube.co, 3), orientationRank(cube.eo, 2), sliceRanks[mask]];
}
function compact(sequence) {
  const out = [];
  for (const move of sequence) {
    const face = Math.floor(move / 3);
    let at = out.length - 1;
    // A commuting opposite turn can be crossed to expose a merge.
    if (Math.floor(out[at] / 3) === opposite(face)) at--;
    if (Math.floor(out[at] / 3) === face) {
      const power = (out[at] % 3 + move % 3 + 2) % 4;
      if (power) out[at] = 3*face + power - 1;
      else out.splice(at, 1);
    } else out.push(move);
  }
  return out;
}
function solve(facelets, tables, options = {}) {
  const {twist, flip, slice, cp, ep, sp, twistSlice, flipSlice, twistFlip,
    cornerSlice, edgeSlice, twistOrientedSlice, sliceOrientation,
    cornerEdgeGroup, edgeCornerGroup, edgeGroup, cornerGroup, sphere} = tables;
  const phase1 = new Int8Array(24);
  const phase2 = new Int8Array(24);
  const workCube = Array.from({length: 24}, () => ({cp: [], co: [], ep: [], eo: []}));
  let best = null, initial = null, root, decodePath, suffix, allowance;
  let nodes = 0, finishLength = 0;
  const axes = options.axes ?? 3;
  const target = options.target ?? 14;
  let end = target;
  function h1(t, f, s) {
    return Math.max(
      twistOrientedSlice ? twistOrientedSlice[t*7920+s*16+sliceOrientation[s][f]] : twistSlice[t*495+s],
      flipSlice[f*495+s], twistFlip[t*2048+f]);
  }
  function finish(c, e, s, left, prev, ply) {
    nodes++;
    if (--allowance < 0 || cornerSlice[c*24+s] > left || edgeSlice[e*24+s] > left) return false;
    if (cornerEdgeGroup && (cornerEdgeGroup[c*70+edgeGroup[e]] > left ||
        edgeCornerGroup[e*70+cornerGroup[c]] > left)) return false;
    if (left === 0) {
      finishLength = ply;
      return c === 0 && e === 0 && s === 0;
    }
    if (sphere && left <= sphere.radius) {
      let step = sphere.find(c,e,s);
      if (!step || (step >>> 4) > left) return false;
      while (step >>> 4) {
        const m = restricted[(step & 15)-1];
        phase2[ply++] = m;
        c = cp[18*c+m];
        e = ep[18*e+m];
        s = sp[18*s+m];
        step = sphere.find(c,e,s);
      }
      finishLength = ply;
      return true;
    }
    for (const m of (ply ? nextRestricted : nextBoundary)[prev]) {
      phase2[ply] = m;
      if (finish(cp[c*18+m], ep[e*18+m], sp[s*18+m], left-1, Math.floor(m/3), ply+1))
        return true;
      if (allowance <= 0) break;
    }
    return false;
  }
  function bridge(ply, prev) {
    for (let i = 0; i < ply; i++) apply(i ? workCube[i-1] : root, phase1[i], workCube[i]);
    const cube = ply ? workCube[ply-1] : root;
    const c = permutationRank(cube.cp);
    const e = permutationRank(cube.ep.slice(0, 8));
    const s = permutationRank(cube.ep.slice(8).map(p => p-8));
    const lower = Math.max(cornerSlice[c*24+s], edgeSlice[e*24+s],
      cornerEdgeGroup ? cornerEdgeGroup[c*70+edgeGroup[e]] : 0,
      edgeCornerGroup ? edgeCornerGroup[e*70+cornerGroup[c]] : 0);
    const upper = best ? best.length - ply - 1 + 2*suffix.length : 18;
    for (let depth = lower; depth <= Math.min(18, upper) && allowance > 0; depth++) {
      if (!finish(c, e, s, depth, prev, 0)) continue;
      const candidate = compact(decodePath([...phase1.slice(0, ply),
        ...phase2.slice(0, finishLength), ...suffix]));
      if (!best || candidate.length < best.length) {
        best = candidate;
        initial ??= candidate.length;
      }
      break;
    }
  }
  function descend(t, f, s, left, prev, ply) {
    nodes++;
    if (--allowance < 0 || flipSlice[f*495+s] > left || twistFlip[t*2048+f] > left) return;
    if ((twistOrientedSlice ? twistOrientedSlice[t*7920+s*16+sliceOrientation[s][f]] :
        twistSlice[t*495+s]) > left) return;
    if (left === 0) {
      bridge(ply, prev);
      return;
    }
    for (const m of nextFull[prev]) {
      // If the final turn preserves the subgroup, its predecessor was already
      // in the subgroup, where the second phase could make that turn.
      if (left === 1 && preservesSlice[m]) continue;
      phase1[ply] = m;
      descend(twist[t*18+m], flip[f*18+m], slice[s*18+m], left-1, Math.floor(m/3), ply+1);
      if (allowance <= 0 || (best && best.length <= end)) break;
    }
  }
  const views = [];
  let colors = facelets;
  let toOriginal = Array.from({length: 6}, (_, i) => i);
  for (let axis = 0; axis < axes; axis++) {
    const cube = decode(colors);
    const relabel = toOriginal;
    const map = move => 3*relabel[Math.floor(move/3)] + move%3;
    views.push({cube, map: seq => seq.map(map)});
    if (options.reverse ?? true)
      views.push({cube: invertCube(cube), map: seq => seq.reverse().map(m => map(inverse(m)))});
    colors = rotate(colors);
    toOriginal = rotateColor.map((_, i) => toOriginal[rotateColor.indexOf(i)]);
  }
  function probe(view, depth, quota, pre = -1) {
    decodePath = view.map;
    root = view.cube;
    suffix = [];
    if (pre >= 0) {
      // Solve p*C first, then append p to recover a solution for C.
      const copy = {cp: [], co: [], ep: [], eo: []};
      apply(invertCube(root), inverse(pre), copy);
      root = invertCube(copy);
      suffix = [pre];
    }
    const [t,f,s] = coordinates(root);
    allowance = quota;
    descend(t,f,s,depth,6,0);
  }
  const first = views[0];
  const [t,f,s] = coordinates(first.cube);
  for (let depth = h1(t,f,s); best === null && depth <= 12; depth++)
    probe(first, depth, 10_000_000);
  if (!best) throw new Error('Failed to find a fallback solution');
  // The competition target can stop a short cube at its first valid answer.
  // Check shallow splits first so those cubes benefit from refinement too.
  end = 0;
  for (let depth = h1(t,f,s); depth <= 6 && depth < best.length; depth++)
    probe(first, depth, 150_000);
  end = target;

  const quota = options.quota ?? 270_000;
  const limit = nodes + (options.limit ?? 18_000_000);
  const improving = () => best.length > end && nodes < limit;
  for (let depth = 0; depth <= (options.depth ?? 16) && improving(); depth++) {
    for (const view of views) {
      probe(view, depth, Math.min(quota, limit - nodes));
      if (!improving()) break;
    }
  }
  if (options.premoves ?? true) {
    const preTurns = [3,5,6,8,12,14,15,17,0,2,9,11,1,4,7,10,13,16];
    for (let depth = 8; depth <= 12 && improving(); depth++) {
      for (const m of preTurns) {
        for (const view of views) {
          probe(view, depth, Math.min(Math.floor(quota / 8), limit - nodes), m);
          if (!improving()) break;
        }
        if (!improving()) break;
      }
    }
  }
  if (best.reduce(turnFacelets, facelets) !== solved)
    throw new Error('Internal solution verification failed');
  return {moves: best, nodes, initial};
}

function main(input = process.env.MAKEFUN_INPUT_DIR ?? '/input',
              output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output') {
  const tables = buildTables(true);
  const ids = fs.readdirSync(input, {withFileTypes: true})
    .filter(entry => entry.isDirectory() && /^i\d{3}$/.test(entry.name))
    .map(entry => entry.name).sort();
  for (const id of ids) {
    const cube = fs.readFileSync(path.join(input, id, 'cube.txt'), 'utf8').trim();
    const solution = solve(cube, tables).moves.map(m => notation[m]).join(' ');
    const dir = path.join(output, id);
    fs.mkdirSync(dir, {recursive: true});
    fs.writeFileSync(path.join(dir, 'solution.txt'), solution + '\n');
  }
}
if (require.main === module) main(...process.argv.slice(2));
module.exports = {buildTables, compact, decode, inverse, main, notation, solve, solved, turnFacelets};
