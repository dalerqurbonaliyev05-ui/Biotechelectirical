// AVTOMATIK YIG'ILGAN — qo'lda tahrirlamang: cd oyinlar-src && npm run build:server

// lib/shaxmat/online/telegram.ts
var enc = new TextEncoder();
async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}
var toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function validateInitData(initData, botToken, opts = {}) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const check = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac(enc.encode("WebAppData"), botToken);
  const sig = toHex(await hmac(secret, check));
  if (!safeEqual(sig, hash.toLowerCase())) return null;
  const authDate = Number(params.get("auth_date"));
  const now = opts.now ?? Math.floor(Date.now() / 1e3);
  if (!Number.isFinite(authDate) || now - authDate > (opts.maxAgeSec ?? 24 * 3600)) return null;
  try {
    const user = JSON.parse(params.get("user") ?? "");
    if (!user || typeof user.id !== "number") return null;
    return { user, startParam: params.get("start_param"), authDate };
  } catch {
    return null;
  }
}
function displayName(u) {
  const n = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return (n || u.username || `Foydalanuvchi ${u.id}`).slice(0, 40);
}

// lib/shaxmat/rules.config.ts
var RULES = {
  connection: { maxDistance: 2, knightDistance: 3 },
  production: { Q: 10, B: 4 },
  consumption: { K: 1, Q: 0, R: 2, B: 0, N: 2, P: 1, L: 1, A: 1 },
  overload: { maxSteps: 3, blockDoublePush: true },
  consumers: {
    city: { squares: ["d4", "e4", "d5", "e5"], mw: 2 },
    factory: { squares: ["c4", "f4", "c5", "f5"], mw: 1 }
  },
  blackoutMoves: 2,
  moveLimit: 40,
  bessBuffer: 3,
  fiftyMoveHalfmoves: 100,
  repetitionCount: 3,
  ai: {
    easy: { maxDepth: 2, timeMs: 400, blunder: 0.3, blunderMargin: 150 },
    medium: { maxDepth: 3, timeMs: 1500, blunder: 0.05, blunderMargin: 40 },
    hard: { maxDepth: 6, timeMs: 3500, blunder: 0, blunderMargin: 0 }
  },
  eval: {
    material: { P: 100, N: 320, B: 330, R: 500, Q: 900, L: 150, A: 150 },
    unpoweredLoss: 0.45,
    kingUnpowered: 250,
    kingTimer: 500,
    overloadPerMw: 12,
    overloadFlat: 60,
    supplyBase: 14,
    supplyEndgame: 70,
    weakLink: 12,
    centre: 6,
    kingShield: 10,
    mobility: 2
  }
};

// lib/shaxmat/types.ts
var other = (c) => c === "w" ? "b" : "w";
var PAWN = 1;
var KNIGHT = 2;
var BISHOP = 3;
var ROOK = 4;
var QUEEN = 5;
var KING = 6;
var RELAY = 7;
var BATTERY = 8;
var KIND_LETTER = ["", "P", "N", "B", "R", "Q", "K", "L", "A"];
var DEFAULT_OPTIONS = { powerRules: true, extended: false };

// lib/shaxmat/board.ts
var FILE = new Int8Array(64);
var RANK = new Int8Array(64);
for (let s = 0; s < 64; s++) {
  FILE[s] = s & 7;
  RANK[s] = s >> 3;
}
var sq = (file, rank) => rank * 8 + file;
var inside = (file, rank) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
function sqName(s) {
  return "abcdefgh"[FILE[s]] + String(RANK[s] + 1);
}
function parseSq(name) {
  const f = name.charCodeAt(0) - 97;
  const r = name.charCodeAt(1) - 49;
  if (!inside(f, r) || name.length !== 2) throw new Error(`Noto'g'ri katak: ${name}`);
  return sq(f, r);
}
var colorOf = (p) => p > 0 ? "w" : "b";
var kindOf = (p) => p < 0 ? -p : p;
var signOf = (c) => c === "w" ? 1 : -1;
var isColor = (p, c) => c === "w" ? p > 0 : p < 0;
function cheb(a, b) {
  const df = FILE[a] - FILE[b];
  const dr = RANK[a] - RANK[b];
  return Math.max(df < 0 ? -df : df, dr < 0 ? -dr : dr);
}
var KNIGHT_D = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2]
];
var KING_D = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1]
];
var DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
];
var KNIGHT_TO = [];
var KING_TO = [];
var RAYS = [];
var PAWN_FROM = { w: [], b: [] };
for (let s = 0; s < 64; s++) {
  const f = FILE[s];
  const r = RANK[s];
  KNIGHT_TO.push(KNIGHT_D.filter(([a, b]) => inside(f + a, r + b)).map(([a, b]) => sq(f + a, r + b)));
  KING_TO.push(KING_D.filter(([a, b]) => inside(f + a, r + b)).map(([a, b]) => sq(f + a, r + b)));
  RAYS.push(
    DIRS.map(([a, b]) => {
      const line = [];
      for (let k = 1; ; k++) {
        if (!inside(f + a * k, r + b * k)) break;
        line.push(sq(f + a * k, r + b * k));
      }
      return line;
    })
  );
  PAWN_FROM.w.push([-1, 1].filter((a) => inside(f + a, r - 1)).map((a) => sq(f + a, r - 1)));
  PAWN_FROM.b.push([-1, 1].filter((a) => inside(f + a, r + 1)).map((a) => sq(f + a, r + 1)));
}
function emptyState(options = DEFAULT_OPTIONS) {
  return {
    options: { ...options },
    board: new Array(64).fill(0),
    turn: "w",
    castling: "",
    ep: -1,
    halfmove: 0,
    fullmove: 1,
    moves: { w: 0, b: 0 },
    blackout: { w: null, b: null },
    bess: { w: RULES.bessBuffer, b: RULES.bessBuffer },
    history: [],
    result: null
  };
}
var START_ROW = [4, 2, 3, 5, 6, 3, 2, 4];
function startingState(options = DEFAULT_OPTIONS) {
  const st = emptyState(options);
  for (let f = 0; f < 8; f++) {
    st.board[sq(f, 0)] = START_ROW[f];
    st.board[sq(f, 1)] = 1;
    st.board[sq(f, 6)] = -1;
    st.board[sq(f, 7)] = -START_ROW[f];
  }
  if (options.extended) {
    st.board[sq(1, 1)] = RELAY;
    st.board[sq(6, 1)] = BATTERY;
    st.board[sq(1, 6)] = -RELAY;
    st.board[sq(6, 6)] = -BATTERY;
  }
  st.castling = "KQkq";
  st.history = [positionKey(st)];
  return st;
}
function findKing(board, c) {
  const k = c === "w" ? KING : -KING;
  for (let s = 0; s < 64; s++) if (board[s] === k) return s;
  return -1;
}
function positionKey(st) {
  let ep = "-";
  if (st.ep >= 0) {
    const pawn = st.turn === "w" ? 1 : -1;
    const r = RANK[st.ep] + (st.turn === "w" ? -1 : 1);
    const f = FILE[st.ep];
    const can = [f - 1, f + 1].some((ff) => inside(ff, r) && st.board[sq(ff, r)] === pawn);
    if (can) ep = String(st.ep);
  }
  let key = st.board.join(",") + "|" + st.turn + st.castling + ep;
  if (st.options.powerRules) {
    key += `|${st.blackout.w ?? "-"}${st.blackout.b ?? "-"}|${st.bess.w}${st.bess.b}`;
  }
  return key;
}

// lib/shaxmat/power.ts
function lineClear(board, a, b) {
  let step;
  if (FILE[a] === FILE[b]) step = RANK[a] < RANK[b] ? 8 : -8;
  else if (RANK[a] === RANK[b]) step = FILE[a] < FILE[b] ? 1 : -1;
  else return false;
  for (let s = a + step; s !== b; s += step) if (board[s] !== 0) return false;
  return true;
}
function isLinked(board, a, b) {
  const d = cheb(a, b);
  if (d <= RULES.connection.maxDistance) return true;
  const ka = kindOf(board[a]);
  const kb = kindOf(board[b]);
  if ((ka === KNIGHT || kb === KNIGHT) && d <= RULES.connection.knightDistance) return true;
  if ((ka === ROOK || kb === ROOK) && lineClear(board, a, b)) return true;
  return false;
}
var SQS = new Int8Array(32);
var PAR = new Int8Array(32);
var HAS_GEN = new Uint8Array(32);
var HAS_BUF = new Uint8Array(32);
function find(i) {
  while (PAR[i] !== i) {
    PAR[i] = PAR[PAR[i]];
    i = PAR[i];
  }
  return i;
}
function powerFor(board, color, bessBuf, out, genOut) {
  let n = 0;
  for (let s = 0; s < 64; s++) if (isColor(board[s], color)) SQS[n++] = s;
  for (let i = 0; i < n; i++) {
    PAR[i] = i;
    HAS_GEN[i] = 0;
    HAS_BUF[i] = 0;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj && isLinked(board, SQS[i], SQS[j])) PAR[ri] = rj;
    }
  }
  for (let i = 0; i < n; i++) {
    const k = kindOf(board[SQS[i]]);
    const r = find(i);
    if (k === QUEEN || k === BISHOP) HAS_GEN[r] = 1;
    else if (k === BATTERY && bessBuf > 0) HAS_BUF[r] = 1;
  }
  for (let i = 0; i < n; i++) {
    const r = find(i);
    out[SQS[i]] = HAS_GEN[r] || HAS_BUF[r] ? 1 : 0;
    if (genOut) genOut[SQS[i]] = HAS_GEN[r];
  }
}
function computePower(st) {
  const out = new Uint8Array(64);
  if (!st.options.powerRules) {
    for (let s = 0; s < 64; s++) out[s] = st.board[s] !== 0 ? 1 : 0;
    return out;
  }
  powerFor(st.board, "w", st.bess.w, out);
  powerFor(st.board, "b", st.bess.b, out);
  return out;
}
function nextBessBuffer(board, color, buf) {
  const bat = color === "w" ? BATTERY : -BATTERY;
  let at = -1;
  for (let s = 0; s < 64; s++)
    if (board[s] === bat) {
      at = s;
      break;
    }
  if (at < 0) return buf;
  const out = new Uint8Array(64);
  const gen = new Uint8Array(64);
  powerFor(board, color, buf, out, gen);
  return gen[at] ? RULES.bessBuffer : Math.max(0, buf - 1);
}
var CONS_BY_KIND = () => {
  const c = RULES.consumption;
  return [0, c.P, c.N, c.B, c.R, c.Q, c.K, c.L, c.A];
};
function economy(board) {
  const cons = CONS_BY_KIND();
  const e = {
    production: { w: 0, b: 0 },
    consumption: { w: 0, b: 0 },
    overloaded: { w: false, b: false }
  };
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p) continue;
    const c = p > 0 ? "w" : "b";
    const k = kindOf(p);
    if (k === QUEEN) e.production[c] += RULES.production.Q;
    else if (k === BISHOP) e.production[c] += RULES.production.B;
    e.consumption[c] += cons[k];
  }
  e.overloaded.w = e.consumption.w > e.production.w;
  e.overloaded.b = e.consumption.b > e.production.b;
  return e;
}
var W_SQ = new Int8Array(32);
var W_ADJ = new Int32Array(32);
var W_DISC = new Int16Array(32);
var W_LOW = new Int16Array(32);

// lib/shaxmat/attacks.ts
function isAttacked(board, target, by, pw) {
  const sg = signOf(by);
  for (const s of PAWN_FROM[by][target]) if (board[s] === sg * PAWN && (!pw || pw[s])) return true;
  for (const s of KNIGHT_TO[target]) if (board[s] === sg * KNIGHT && (!pw || pw[s])) return true;
  for (const s of KING_TO[target]) {
    const p = board[s] * sg;
    if ((p === KING || p === RELAY || p === BATTERY) && (!pw || pw[s])) return true;
  }
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[target][d];
    for (let i = 0; i < ray.length; i++) {
      const p = board[ray[i]];
      if (p === 0) continue;
      const k = p * sg;
      if ((d < 4 ? k === ROOK : k === BISHOP) || k === QUEEN) {
        if (!pw || pw[ray[i]]) return true;
      }
      break;
    }
  }
  return false;
}

// lib/shaxmat/scoring.ts
function consumerCells() {
  const c = RULES.consumers;
  return [
    ...c.city.squares.map((n) => ({ sq: parseSq(n), mw: c.city.mw, kind: "city" })),
    ...c.factory.squares.map((n) => ({ sq: parseSq(n), mw: c.factory.mw, kind: "factory" }))
  ];
}
function cellSupplies(board, pw) {
  return consumerCells().map((cell) => {
    const p = board[cell.sq];
    let owner = null;
    if (p !== 0) {
      if (pw[cell.sq]) owner = colorOf(p);
    } else {
      const w = isAttacked(board, cell.sq, "w", pw);
      const b = isAttacked(board, cell.sq, "b", pw);
      if (w && !b) owner = "w";
      else if (b && !w) owner = "b";
    }
    return { ...cell, owner };
  });
}
function supplyTotals(board, pw) {
  const cells = cellSupplies(board, pw);
  let w = 0;
  let b = 0;
  for (const c of cells) {
    if (c.owner === "w") w += c.mw;
    else if (c.owner === "b") b += c.mw;
  }
  return { w, b, cells };
}

// lib/shaxmat/moves.ts
var PROMOS = [QUEEN, ROOK, BISHOP, KNIGHT];
var POWER_CACHE = /* @__PURE__ */ new WeakMap();
function cachedPower(st) {
  return POWER_CACHE.get(st) ?? computePower(st);
}
function isInCheck(st, pw) {
  const k = findKing(st.board, st.turn);
  if (k < 0) return false;
  return isAttacked(st.board, k, other(st.turn), st.options.powerRules ? pw ?? cachedPower(st) : null);
}
function prepareCtx(st) {
  const pw = cachedPower(st);
  const overloaded = st.options.powerRules ? economy(st.board).overloaded[st.turn] : false;
  let prot = null;
  if (st.options.extended) {
    const enemy = other(st.turn);
    const relay = signOf(enemy) * RELAY;
    for (let s = 0; s < 64; s++) {
      if (st.board[s] !== relay || !pw[s]) continue;
      for (const a of KING_TO[s]) {
        const p = st.board[a];
        if (!p || !isColor(p, enemy)) continue;
        const k = kindOf(p);
        if (k === KING || k === RELAY) continue;
        (prot ??= new Uint8Array(64))[a] = 1;
      }
    }
  }
  return { pw, overloaded, prot };
}
function genPseudo(st, ctx, quiet = true) {
  const { board } = st;
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const power = st.options.powerRules;
  const out = [];
  const maxLen = ctx.overloaded ? RULES.overload.maxSteps : 8;
  const capturable = (t) => {
    const p = board[t];
    return p !== 0 && !isColor(p, me) && kindOf(p) !== KING && !(ctx.prot && ctx.prot[t]);
  };
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || !isColor(p, me)) continue;
    if (power && !ctx.pw[s]) continue;
    const k = kindOf(p);
    const f = FILE[s];
    const r = RANK[s];
    if (k === PAWN) {
      const dir = sg;
      const startRank = me === "w" ? 1 : 6;
      const promoRank = me === "w" ? 7 : 0;
      const one = s + 8 * dir;
      if (board[one] === 0) {
        if (RANK[one] === promoRank) for (const pr of PROMOS) out.push({ from: s, to: one, promo: pr });
        else if (quiet) {
          out.push({ from: s, to: one });
          const two = s + 16 * dir;
          if (r === startRank && board[two] === 0 && !(ctx.overloaded && RULES.overload.blockDoublePush))
            out.push({ from: s, to: two, kind: "double" });
        }
      }
      for (const df of [-1, 1]) {
        if (!inside(f + df, r + dir)) continue;
        const t = sq(f + df, r + dir);
        if (capturable(t)) {
          const cap = board[t];
          if (RANK[t] === promoRank) for (const pr of PROMOS) out.push({ from: s, to: t, promo: pr, capture: cap });
          else out.push({ from: s, to: t, capture: cap });
        } else if (t === st.ep && board[t] === 0) {
          const cs = sq(f + df, r);
          if (board[cs] === -sg * PAWN && !(ctx.prot && ctx.prot[cs]))
            out.push({ from: s, to: t, kind: "ep", capture: board[cs] });
        }
      }
    } else if (k === KNIGHT) {
      for (const t of KNIGHT_TO[s]) {
        if (board[t] === 0) {
          if (quiet) out.push({ from: s, to: t });
        } else if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
      }
    } else if (k === KING || k === RELAY || k === BATTERY) {
      for (const t of KING_TO[s]) {
        if (board[t] === 0) {
          if (quiet) out.push({ from: s, to: t });
        } else if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
      }
      if (k === KING && quiet) genCastling(st, ctx, s, out);
    } else {
      const from = k === BISHOP ? 4 : 0;
      const to = k === ROOK ? 4 : 8;
      for (let d = from; d < to; d++) {
        const ray = RAYS[s][d];
        const len = Math.min(ray.length, maxLen);
        for (let i = 0; i < len; i++) {
          const t = ray[i];
          if (board[t] === 0) {
            if (quiet) out.push({ from: s, to: t });
            continue;
          }
          if (capturable(t)) out.push({ from: s, to: t, capture: board[t] });
          break;
        }
      }
    }
  }
  void you;
  return out;
}
function genCastling(st, ctx, ks, out) {
  const me = st.turn;
  const you = other(me);
  const base = me === "w" ? 0 : 56;
  if (ks !== base + 4) return;
  const sg = signOf(me);
  const pw = st.options.powerRules ? ctx.pw : null;
  const { board } = st;
  const rights = st.castling;
  const kSide = rights.includes(me === "w" ? "K" : "k");
  const qSide = rights.includes(me === "w" ? "Q" : "q");
  if (!kSide && !qSide) return;
  if (isAttacked(board, ks, you, pw)) return;
  if (kSide && board[base + 7] === sg * ROOK && board[base + 5] === 0 && board[base + 6] === 0) {
    if ((!pw || ctx.pw[base + 7]) && !isAttacked(board, base + 5, you, pw) && !isAttacked(board, base + 6, you, pw))
      out.push({ from: ks, to: base + 6, kind: "castle-k" });
  }
  if (qSide && board[base] === sg * ROOK && board[base + 1] === 0 && board[base + 2] === 0 && board[base + 3] === 0) {
    if ((!pw || ctx.pw[base]) && !isAttacked(board, base + 3, you, pw) && !isAttacked(board, base + 2, you, pw))
      out.push({ from: ks, to: base + 2, kind: "castle-q" });
  }
}
function legalMoves(st, ctx = prepareCtx(st), quiet = true) {
  if (st.result) return [];
  const pseudo = genPseudo(st, ctx, quiet);
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const power = st.options.powerRules;
  const b = st.board.slice();
  const ksq = findKing(b, me);
  const epw = new Uint8Array(64);
  const out = [];
  const buf = st.bess[you];
  for (const m of pseudo) {
    const piece = b[m.from];
    const dst = b[m.to];
    let capSq = -1;
    let capVal = 0;
    let rookFrom = -1;
    let rookTo = -1;
    b[m.to] = m.promo ? sg * m.promo : piece;
    b[m.from] = 0;
    if (m.kind === "ep") {
      capSq = sq(FILE[m.to], RANK[m.from]);
      capVal = b[capSq];
      b[capSq] = 0;
    } else if (m.kind === "castle-k") {
      rookFrom = m.to + 1;
      rookTo = m.to - 1;
    } else if (m.kind === "castle-q") {
      rookFrom = m.to - 2;
      rookTo = m.to + 1;
    }
    if (rookFrom >= 0) {
      b[rookTo] = b[rookFrom];
      b[rookFrom] = 0;
    }
    const k = kindOf(piece) === KING ? m.to : ksq;
    let attacked = false;
    if (k >= 0) {
      attacked = isAttacked(b, k, you, null);
      if (attacked && power) {
        powerFor(b, you, buf, epw);
        attacked = isAttacked(b, k, you, epw);
      }
    }
    if (rookFrom >= 0) {
      b[rookFrom] = b[rookTo];
      b[rookTo] = 0;
    }
    if (capSq >= 0) b[capSq] = capVal;
    b[m.from] = piece;
    b[m.to] = dst;
    if (!attacked) out.push(m);
  }
  return out;
}
var CORNER_RIGHT = { 0: "Q", 7: "K", 56: "q", 63: "k" };
function applyMoveCore(st, mv) {
  const me = st.turn;
  const you = other(me);
  const sg = signOf(me);
  const board = st.board.slice();
  const piece = board[mv.from];
  const kind = kindOf(piece);
  let captured = board[mv.to];
  board[mv.to] = mv.promo ? sg * mv.promo : piece;
  board[mv.from] = 0;
  if (mv.kind === "ep") {
    const cs = sq(FILE[mv.to], RANK[mv.from]);
    captured = board[cs];
    board[cs] = 0;
  } else if (mv.kind === "castle-k") {
    board[mv.to - 1] = board[mv.to + 1];
    board[mv.to + 1] = 0;
  } else if (mv.kind === "castle-q") {
    board[mv.to + 1] = board[mv.to - 2];
    board[mv.to - 2] = 0;
  }
  let castling = st.castling;
  if (kind === KING) castling = castling.replace(me === "w" ? /[KQ]/g : /[kq]/g, "");
  for (const s of [mv.from, mv.to]) {
    const right = CORNER_RIGHT[s];
    if (right) castling = castling.replace(right, "");
  }
  const next = {
    options: st.options,
    board,
    turn: you,
    castling,
    ep: mv.kind === "double" ? mv.from + mv.to >> 1 : -1,
    halfmove: kind === PAWN || captured !== 0 ? 0 : st.halfmove + 1,
    fullmove: me === "b" ? st.fullmove + 1 : st.fullmove,
    moves: { ...st.moves, [me]: st.moves[me] + 1 },
    blackout: { ...st.blackout },
    bess: { ...st.bess },
    history: st.history,
    result: null
  };
  if (st.options.powerRules) updateEnergy(next, me);
  return next;
}
function updateEnergy(st, mover) {
  const { board } = st;
  st.bess[mover] = nextBessBuffer(board, mover, st.bess[mover]);
  const pw = new Uint8Array(64);
  powerFor(board, "w", st.bess.w, pw);
  powerFor(board, "b", st.bess.b, pw);
  POWER_CACHE.set(st, pw);
  const lost = { w: false, b: false };
  let reason = "blackout-timer";
  for (const c of ["w", "b"]) {
    const ks = findKing(board, c);
    if (ks < 0 || pw[ks]) {
      st.blackout[c] = null;
      continue;
    }
    if (!hasSource(board, c, st.bess[c])) {
      lost[c] = true;
      reason = "blackout-generator";
    } else if (st.blackout[c] === null) {
      st.blackout[c] = RULES.blackoutMoves;
    } else if (c === mover) {
      st.blackout[c] = st.blackout[c] - 1;
      if (st.blackout[c] <= 0) lost[c] = true;
    }
  }
  if (lost.w && lost.b) st.result = { winner: null, reason: "mutual-blackout" };
  else if (lost.w || lost.b) st.result = { winner: lost.w ? "b" : "w", reason };
  else if (st.moves.w >= RULES.moveLimit && st.moves.b >= RULES.moveLimit) st.result = moveLimitResult(st, pw);
}
function hasSource(board, c, bessBuf) {
  const sg = signOf(c);
  for (let s = 0; s < 64; s++) {
    const p = board[s] * sg;
    if (p === QUEEN || p === BISHOP || p === BATTERY && bessBuf > 0) return true;
  }
  return false;
}
function moveLimitResult(st, pw = computePower(st)) {
  const sup = supplyTotals(st.board, pw);
  const eco = economy(st.board);
  const score = {
    supply: { w: sup.w, b: sup.b },
    production: { w: eco.production.w, b: eco.production.b }
  };
  let winner = null;
  if (sup.w !== sup.b) winner = sup.w > sup.b ? "w" : "b";
  else if (eco.production.w !== eco.production.b) winner = eco.production.w > eco.production.b ? "w" : "b";
  return { winner, reason: "move-limit", score };
}

// lib/shaxmat/game.ts
function sameMove(a, b) {
  return a.from === b.from && a.to === b.to && (a.promo ?? 0) === (b.promo ?? 0);
}
function findLegal(st, mv) {
  const list = legalMoves(st);
  const exact = list.find((m) => sameMove(mv, m));
  if (exact) return exact;
  if (mv.promo === void 0) return list.find((m) => m.from === mv.from && m.to === mv.to && m.promo === 5) ?? null;
  return null;
}
function noMovesResult(st) {
  const me = st.turn;
  if (isInCheck(st)) return { winner: other(me), reason: "mate" };
  if (st.options.powerRules && st.blackout[me] !== null) return { winner: other(me), reason: "blackout-stuck" };
  return { winner: null, reason: "stalemate" };
}
function insufficientMaterial(st) {
  let minors = 0;
  for (const p of st.board) {
    const k = kindOf(p);
    if (k === 0 || k === KING) continue;
    if (k === 2 || k === 3) minors++;
    else return false;
  }
  return minors <= 1;
}
function applyMove(st, mv) {
  if (st.result) throw new Error("O'yin tugagan");
  const legal = findLegal(st, mv);
  if (!legal) throw new Error(`Noqonuniy yurish: ${sqName(mv.from)}-${sqName(mv.to)}`);
  const next = applyMoveCore(st, legal);
  next.history = [...st.history, positionKey(next)];
  if (next.result) return next;
  const key = next.history[next.history.length - 1];
  let reps = 0;
  for (const h of next.history) if (h === key) reps++;
  if (reps >= RULES.repetitionCount) {
    next.result = { winner: null, reason: "repetition" };
    return next;
  }
  if (legalMoves(next).length === 0) {
    next.result = noMovesResult(next);
    return next;
  }
  if (!next.options.powerRules) {
    if (next.halfmove >= RULES.fiftyMoveHalfmoves) next.result = { winner: null, reason: "fifty-move" };
    else if (insufficientMaterial(next)) next.result = { winner: null, reason: "insufficient" };
  }
  return next;
}
function resign(st, loser) {
  return { ...st, result: { winner: other(loser), reason: "resign" } };
}
function moveToSan(before, mv, after) {
  const piece = before.board[mv.from];
  const kind = kindOf(piece);
  let san;
  if (mv.kind === "castle-k") san = "O-O";
  else if (mv.kind === "castle-q") san = "O-O-O";
  else {
    const capture = mv.capture !== void 0 && mv.capture !== 0;
    if (kind === PAWN) {
      san = capture ? "abcdefgh"[FILE[mv.from]] + "x" : "";
      san += sqName(mv.to);
      if (mv.promo) san += "=" + KIND_LETTER[mv.promo];
    } else {
      san = KIND_LETTER[kind];
      if (kind !== KING && kind !== RELAY && kind !== BATTERY) {
        const others = legalMoves(before).filter(
          (m) => m.to === mv.to && m.from !== mv.from && before.board[m.from] === piece
        );
        if (others.length) {
          const sameFile = others.some((m) => FILE[m.from] === FILE[mv.from]);
          const sameRank = others.some((m) => RANK[m.from] === RANK[mv.from]);
          if (!sameFile) san += "abcdefgh"[FILE[mv.from]];
          else if (!sameRank) san += String(RANK[mv.from] + 1);
          else san += sqName(mv.from);
        }
      }
      san += (capture ? "x" : "") + sqName(mv.to);
    }
  }
  if (after) {
    if (after.result?.reason === "mate") san += "#";
    else if (isInCheck(after)) san += "+";
  }
  return san;
}
function emptyRecord(options = {}) {
  return { v: 1, options: { ...DEFAULT_OPTIONS, ...options }, moves: [] };
}
function replay(rec) {
  let st = startingState(rec.options);
  const out = { states: [st], moves: [], sans: [] };
  for (const m of rec.moves) {
    const legal = st.result ? null : findLegal(st, m);
    if (!legal) break;
    const next = applyMove(st, legal);
    out.sans.push(moveToSan(st, legal, next));
    out.moves.push(legal);
    out.states.push(next);
    st = next;
  }
  if (rec.resigned && !st.result) {
    st = resign(st, rec.resigned);
    out.states[out.states.length - 1] = st;
  } else if (rec.final && !st.result) {
    st = { ...st, result: rec.final };
    out.states[out.states.length - 1] = st;
  }
  return out;
}

// lib/shaxmat/online/room.ts
var ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function newRoomCode(rand = Math.random) {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length)];
  return s;
}
function isRoomCode(v) {
  return typeof v === "string" && /^[2-9A-HJ-NP-Z]{6}$/.test(v);
}
function normalizeCode(v) {
  if (typeof v !== "string") return null;
  const c = v.trim().toUpperCase();
  return isRoomCode(c) ? c : null;
}
function sanitizeOptions(o) {
  const x = o ?? {};
  const powerRules = x.powerRules !== false;
  return { powerRules, extended: powerRules && x.extended === true };
}
var AWAY_MS = 45e3;
var other2 = (c) => c === "w" ? "b" : "w";
var turnOf = (room) => room.moves.length % 2 === 0 ? "w" : "b";
function newDraw() {
  return { offer: null, lastPly: { w: -1, b: -1 } };
}
function createRoom(code, options, creator, color, timeMin) {
  const limitMs = timeMin ? timeMin * 6e4 : 0;
  return {
    code,
    options,
    moves: [],
    resigned: null,
    white: color === "w" ? creator : null,
    black: color === "b" ? creator : null,
    status: "waiting",
    result: null,
    version: 0,
    clock: limitMs ? { limitMs, w: limitMs, b: limitMs, since: null } : null,
    draw: newDraw(),
    abandoned: null,
    rated: false,
    ratingChange: null
  };
}
function stopClock(room, now) {
  const c = room.clock;
  if (!c || c.since === null) return c;
  const t = turnOf(room);
  return { ...c, [t]: Math.max(0, c[t] - (now - c.since)), since: null };
}
function settleClock(room, now, seen) {
  const c = room.clock;
  if (room.status !== "playing" || !c || c.since === null) return room;
  const t = turnOf(room);
  const flagAt = c.since + c[t];
  if (now < flagAt) return room;
  const last = seen[t];
  const away = last === null || flagAt - last > AWAY_MS;
  return {
    ...room,
    status: "finished",
    result: { winner: other2(t), reason: "timeout" },
    clock: { ...c, [t]: 0, since: null },
    draw: { ...room.draw, offer: null },
    abandoned: away ? t : null,
    version: room.version + 1
  };
}
function colorOfUser(room, userId) {
  if (room.white?.id === userId) return "w";
  if (room.black?.id === userId) return "b";
  return null;
}
function joinRoom(room, user, opts = {}) {
  if (colorOfUser(room, user.id)) return { ok: true, room };
  if (room.white && room.black) return { ok: false, error: "full" };
  if (room.status === "finished") return { ok: false, error: "finished" };
  const next = { ...room, version: room.version + 1, rated: opts.rated ?? false };
  if (!room.white) next.white = user;
  else next.black = user;
  next.status = "playing";
  if (next.clock) next.clock = { ...next.clock, since: opts.now ?? Date.now() };
  return { ok: true, room: next };
}
function withRatings(room, ratings) {
  const put = (p) => p && ratings[p.id] !== void 0 ? { ...p, rating: ratings[p.id] } : p;
  return { ...room, white: put(room.white), black: put(room.black) };
}
function toRecord(room) {
  const rec = emptyRecord(room.options);
  rec.moves = room.moves;
  if (room.resigned) rec.resigned = room.resigned;
  return rec;
}
function lastState(room) {
  const r = replay(toRecord(room));
  return r.states[r.states.length - 1];
}
function makeMove(room, userId, mv, now = Date.now()) {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status === "waiting") return { ok: false, error: "waiting" };
  if (room.status === "finished") return { ok: false, error: "finished" };
  if (!Number.isInteger(mv.from) || !Number.isInteger(mv.to) || mv.from < 0 || mv.from > 63 || mv.to < 0 || mv.to > 63) {
    return { ok: false, error: "bad-request" };
  }
  const st = lastState(room);
  if (st.turn !== color) return { ok: false, error: "not-your-turn" };
  const legal = findLegal(st, mv);
  if (!legal) return { ok: false, error: "illegal-move" };
  const after = applyMove(st, legal);
  const entry = legal.promo ? { from: legal.from, to: legal.to, promo: legal.promo } : { from: legal.from, to: legal.to };
  let clock = room.clock;
  if (clock && clock.since !== null) {
    const spent = now - clock.since;
    clock = { ...clock, [color]: Math.max(0, clock[color] - spent), since: after.result ? null : now };
  }
  const draw = room.draw.offer && room.draw.offer !== color ? { ...room.draw, offer: null } : room.draw;
  return {
    ok: true,
    room: {
      ...room,
      moves: [...room.moves, entry],
      status: after.result ? "finished" : "playing",
      result: after.result,
      clock,
      draw: after.result ? { ...draw, offer: null } : draw,
      version: room.version + 1
    }
  };
}
function resignRoom(room, userId, now = Date.now()) {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status !== "playing") return { ok: false, error: room.status === "finished" ? "finished" : "waiting" };
  return {
    ok: true,
    room: {
      ...room,
      resigned: color,
      status: "finished",
      result: { winner: other2(color), reason: "resign" },
      clock: stopClock(room, now),
      draw: { ...room.draw, offer: null },
      version: room.version + 1
    }
  };
}
function playingColor(room, userId) {
  const color = colorOfUser(room, userId);
  if (!color) return { ok: false, error: "not-a-player" };
  if (room.status !== "playing") return { ok: false, error: room.status === "finished" ? "finished" : "waiting" };
  return { ok: true, color };
}
function offerDraw(room, userId, now = Date.now()) {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer === other2(p.color)) return acceptDraw(room, userId, now);
  if (room.draw.offer === p.color || room.draw.lastPly[p.color] >= room.moves.length) return { ok: false, error: "draw-not-allowed" };
  return {
    ok: true,
    room: {
      ...room,
      draw: { offer: p.color, lastPly: { ...room.draw.lastPly, [p.color]: room.moves.length } },
      version: room.version + 1
    }
  };
}
function acceptDraw(room, userId, now = Date.now()) {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer !== other2(p.color)) return { ok: false, error: "no-draw-offer" };
  return {
    ok: true,
    room: {
      ...room,
      status: "finished",
      result: { winner: null, reason: "agreement" },
      clock: stopClock(room, now),
      version: room.version + 1
    }
  };
}
function declineDraw(room, userId) {
  const p = playingColor(room, userId);
  if (!p.ok) return p;
  if (room.draw.offer !== other2(p.color)) return { ok: false, error: "no-draw-offer" };
  return { ok: true, room: { ...room, draw: { ...room.draw, offer: null }, version: room.version + 1 } };
}
function roomView(room) {
  return room;
}

// lib/shaxmat/online/rating.ts
var RATING = {
  /** Yangi o'yinchi */
  start: 100,
  min: 100,
  max: 4e3,
  /** Shu reytingdan boshlab (shu jumladan) yuqori jadval ishlaydi */
  highFrom: 1e3,
  win: { low: 8, high: 12 },
  loss: { low: 7, high: 15 },
  /** Durang taklif qilgan (taklifi qabul qilingan) o'yinchidan */
  drawOfferPenalty: 1,
  /** Ilovadan chiqib ketib, vaqti tugagan o'yinchidan (mag'lubiyatga qo'shimcha) */
  leftPenalty: 1,
  /** Taslim, vaqt tugashi yoki kelishilgan durang shu yurishlardan (ikkala tomon jami) kam bo'lsa — reytingsiz */
  minPlies: 4,
  /** Bir juftlik 24 soatda ko'pi bilan shuncha reytingli o'yin o'ynaydi */
  pairDailyLimit: 5
};
var TIME_CONTROLS = [5, 10, 15];
var DEFAULT_TIME = 10;
function sanitizeTime(v) {
  return TIME_CONTROLS.includes(v) ? v : DEFAULT_TIME;
}
var EARLY_REASONS = /* @__PURE__ */ new Set(["resign", "timeout", "agreement"]);
function ratingEvents(room) {
  if (room.status !== "finished" || !room.result || !room.white || !room.black) return { skip: "not-finished" };
  if (!room.rated) return { skip: "unrated" };
  if (EARLY_REASONS.has(room.result.reason) && room.moves.length < RATING.minPlies) return { skip: "early" };
  const { winner, reason } = room.result;
  const events = ["w", "b"].map((c) => {
    const p = c === "w" ? room.white : room.black;
    const result = winner === null ? "draw" : winner === c ? "win" : "loss";
    let penalty = 0;
    if (reason === "agreement" && room.draw.offer === c) penalty += RATING.drawOfferPenalty;
    if (reason === "timeout" && room.abandoned === c && winner !== c) penalty += RATING.leftPenalty;
    return { color: c, id: p.id, name: p.name, result, penalty };
  });
  return events.sort((a, b) => a.id - b.id);
}
var SKIP_TEXT = {
  unrated: `Reytingsiz o'yin: bu juftlik 24 soatda ${RATING.pairDailyLimit} ta reytingli o'yin o'ynab bo'ldi.`,
  early: `O'yin ${RATING.minPlies} yurishdan oldin tugadi \u2014 reyting o'zgarmadi.`
};

// lib/shaxmat/online/bot.ts
var RULES_TEXT = "\u26A1 Energetika shaxmati \u2014 klassik shaxmat, lekin figuralar energetika tarmog'ida.\n\n\u2022 Figura faqat generatorga (IES/AES, Quyosh/Shamol) ulangan bo'lsagina yuradi.\n\u2022 Raqib Dispetcherini o'chiring (Blackout) yoki 40 yurishdan keyin ko'proq iste'molchini ta'minlang.\n\nTo'liq qoidalar o'yin ichidagi \xABQoidalar\xBB tugmasida.";
var HELP_TEXT = "Buyruqlar:\n/new \u2014 do'st bilan onlayn o'yin (xona yaratiladi)\n/oyin \u2014 o'yinni ochish\n/reyting \u2014 reytingingiz va eng kuchli o'yinchilar\n/qoidalar \u2014 qisqa qoidalar";
var RATING_RULES = `Reyting ${RATING.start} dan boshlanadi (${RATING.min}\u2013${RATING.max}). Onlayn g'alaba +${RATING.win.low}, mag'lubiyat \u2212${RATING.loss.low}; ${RATING.highFrom} va undan yuqorida: +${RATING.win.high} / \u2212${RATING.loss.high}. Durang taklif qilgan \u2212${RATING.drawOfferPenalty}, o'yindan chiqib ketib vaqti tugagan \u2014 mag'lubiyat va yana \u2212${RATING.leftPenalty}.`;
var webAppButton = (text, url) => ({ text, web_app: { url } });
function appLink(env, code) {
  return code ? `${env.appUrl}?room=${encodeURIComponent(code)}` : env.appUrl;
}
function inviteLink(env, code) {
  return `https://t.me/${env.botUsername}?start=${code}`;
}
function parseCommand(text) {
  const m = /^\/([a-zA-Z_]+)(?:@\w+)?(?:\s+(.*))?$/.exec(text.trim());
  if (!m) return { cmd: "", arg: "" };
  return { cmd: m[1].toLowerCase(), arg: (m[2] ?? "").trim() };
}
async function handleUpdate(update, env, io) {
  const msg = update.message;
  if (!msg || !msg.text || !msg.from || msg.chat.type !== "private") return [];
  const chatId = msg.chat.id;
  const reply = (text, keyboard) => ({
    method: "sendMessage",
    body: {
      chat_id: chatId,
      text,
      ...keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {},
      link_preview_options: { is_disabled: true }
    }
  });
  const { cmd, arg } = parseCommand(msg.text);
  if (cmd === "start") {
    const code = normalizeCode(arg);
    if (code) {
      return [
        reply(`Siz ${code} xonasiga taklif qilindingiz. O'yinni ochish uchun tugmani bosing.`, [
          [webAppButton("\u265F O'yinga qo'shilish", appLink(env, code))]
        ])
      ];
    }
    return [
      reply(`Salom, ${displayName(msg.from)}!

${RULES_TEXT}

${HELP_TEXT}`, [
        [webAppButton("\u26A1 O'yinni ochish", appLink(env))]
      ])
    ];
  }
  if (cmd === "new") {
    const rand = io.rand ?? Math.random;
    const color = rand() < 0.5 ? "w" : "b";
    let room = null;
    for (let i = 0; i < 5 && !room; i++) {
      const candidate = createRoom(
        newRoomCode(rand),
        sanitizeOptions({ powerRules: true, extended: false }),
        { id: msg.from.id, name: displayName(msg.from) },
        color,
        DEFAULT_TIME
      );
      if (await io.saveRoom(candidate)) room = candidate;
    }
    if (!room) return [reply("Xona yaratib bo'lmadi, birozdan keyin qayta urinib ko'ring.")];
    const link = inviteLink(env, room.code);
    const side = color === "w" ? "Janub (birinchi yuradi)" : "Shimol";
    return [
      reply(
        `Xona ${room.code} tayyor. Siz \u2014 ${side} tarmog'i, soat ${DEFAULT_TIME} daqiqa.

Do'stingizga havolani yuboring: ${link}`,
        [
          [webAppButton("\u265F O'yinni ochish", appLink(env, room.code))],
          [
            {
              text: "\u{1F4E8} Do'stga yuborish",
              url: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent("Energetika shaxmatida o'ynaymizmi? \u26A1")}`
            }
          ]
        ]
      )
    ];
  }
  if (cmd === "oyin" || cmd === "play") {
    return [reply("O'yinni ochish:", [[webAppButton("\u26A1 Energetika shaxmati", appLink(env))]])];
  }
  if (cmd === "qoidalar" || cmd === "rules") return [reply(`${RULES_TEXT}

\u{1F3C6} ${RATING_RULES}`)];
  if (cmd === "reyting" || cmd === "rating" || cmd === "top") {
    if (!io.player || !io.top) return [reply("Reyting hozircha mavjud emas.")];
    const [me, top] = await Promise.all([io.player(msg.from.id), io.top(10)]);
    const lines = top.map((p, i) => `${i + 1}. ${p.name} \u2014 ${p.rating}`);
    let mine;
    if (me && me.games > 0) {
      const place = io.rank ? await io.rank(me.rating) : null;
      mine = `Sizning reytingingiz: ${me.rating}${place ? ` (${place}-o'rin)` : ""}
O'yinlar: ${me.games} \xB7 g'alaba ${me.wins} \xB7 mag'lubiyat ${me.losses} \xB7 durang ${me.draws}`;
    } else mine = `Sizning reytingingiz: ${RATING.start} (hali reytingli o'yin yo'q)`;
    return [
      reply(`\u{1F3C6} ${mine}

${lines.length ? `Eng kuchli o'yinchilar:
${lines.join("\n")}` : "Hali reytingli o'yinlar yo'q."}

${RATING_RULES}`, [
        [webAppButton("\u26A1 O'ynash", appLink(env))]
      ])
    ];
  }
  return [reply(HELP_TEXT)];
}
export {
  DEFAULT_TIME,
  RATING,
  acceptDraw,
  colorOfUser,
  createRoom,
  declineDraw,
  displayName,
  handleUpdate,
  joinRoom,
  makeMove,
  newDraw,
  newRoomCode,
  normalizeCode,
  offerDraw,
  ratingEvents,
  resignRoom,
  roomView,
  sanitizeOptions,
  sanitizeTime,
  settleClock,
  validateInitData,
  withRatings
};
