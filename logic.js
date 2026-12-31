// 画面に依存しない処理（データの形・盤の配置・AIの返事の読み取り）
export const GENRES = [
  { n: "Politics", ja: "政治", x: 180, y: 190, sub: ["Law", "Diplomacy", "Defense", "Media", "Local", "Elections"] },
  { n: "Life", ja: "くらし", x: 500, y: 150, sub: ["Housing", "Work", "Transport", "Food", "School", "Utilities"] },
  { n: "Money", ja: "お金", x: 820, y: 190, sub: ["Trade", "Tax", "Stocks", "Prices", "Company", "Rates"] },
  { n: "World", ja: "世界", x: 150, y: 510, sub: ["Asia", "Labor", "Conflict", "Africa", "Americas", "Europe"] },
  { n: "Body", ja: "からだ", x: 850, y: 510, sub: ["Mind", "Medicine", "Sleep", "Nutrition", "Aging", "Virus"] },
  { n: "Science", ja: "科学・技術", x: 180, y: 830, sub: ["Space", "AI", "Energy", "Climate", "Animals", "Security"] },
  { n: "Culture", ja: "文化・歴史", x: 500, y: 870, sub: ["Film", "Music", "Books", "Religion", "Language", "Museums"] },
  { n: "Sports", ja: "スポーツ", x: 820, y: 830, sub: ["Athletics", "Baseball", "Basketball", "Volleyball", "Football", "Leagues"] },
];
const CX = 500, CY = 510;
const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
export const cleanSub = (v) => str(v, 60).replace(/\s+/g, " ").trim().slice(0, 24);
export const shortTitle = (q) => { const c = [...String(q).replace(/\s+/g, " ").trim()]; return c.slice(0, 12).join("") + (c.length > 12 ? "…" : ""); };
export const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
export const empty = () => ({ app: "knowledge-sphere", v: 1, cards: [], links: [], no: [], asks: [] });

/** 保存データ・復元ファイルを確かめて、使える形だけにする。形式が違えば null */
export function readState(raw) {
  if (!isObj(raw) || raw.app !== "knowledge-sphere" || raw.v !== 1 || !Array.isArray(raw.cards) || !Array.isArray(raw.links)) return null;
  const out = empty(), ids = new Set();
  for (const c of raw.cards) {
    if (!isObj(c) || typeof c.id !== "string" || !/^[a-z0-9]{1,40}$/.test(c.id) || ids.has(c.id) || !str(c.q, 1)) continue;
    const placed = Number.isInteger(c.g) && c.g >= 0 && c.g < GENRES.length && !!cleanSub(c.sub) && !!str(c.a, 1);
    const n = { id: c.id, q: str(c.q, 1000), a: str(c.a, 4000), t: str(c.t, 40) || shortTitle(c.q), at: Number(c.at) || 0 };
    if (placed) Object.assign(n, { g: c.g, sub: cleanSub(c.sub), done: Number(c.done) || n.at });
    else if (c.sent === true && n.a.trim()) n.sent = true;                                  // AIの順番待ち
    if (placed && str(c.check, 1)) n.check = str(c.check, 200);
    if (placed && isObj(c.raw) && str(c.raw.q, 1) && str(c.raw.a, 1)) n.raw = { q: str(c.raw.q, 1000), a: str(c.raw.a, 4000) };   // 整える前の文
    if (Array.isArray(c.notes)) n.notes = c.notes.filter(isObj).slice(0, 20).map(cleanNote);
    ids.add(c.id); out.cards.push(n);
  }
  const placed = new Set(out.cards.filter((c) => c.done !== undefined).map((c) => c.id)), seen = new Set();
  const pair = (l) => isObj(l) && placed.has(l.a) && placed.has(l.b) && l.a !== l.b;
  for (const l of raw.links) if (pair(l) && !seen.has(pairKey(l.a, l.b))) { seen.add(pairKey(l.a, l.b)); out.links.push({ a: l.a, b: l.b, r: str(l.r, 300), at: Number(l.at) || 0 }); }
  out.no = (Array.isArray(raw.no) ? raw.no : []).filter((k) => typeof k === "string" && k.split("|").every((i) => placed.has(i)));
  out.asks = (Array.isArray(raw.asks) ? raw.asks : []).filter(pair).map((l) => ({ a: l.a, b: l.b, r: str(l.r, 300) }));
  return out;
}
const cleanNote = (n) => ({
  ask: str(n.ask, 1000), text: str(n.text, 12000), web: !!n.web, at: Number(n.at) || 0,
  src: (Array.isArray(n.src) ? n.src : []).filter((s) => isObj(s) && /^https:\/\//.test(s.u)).slice(0, 12).map((s) => ({ u: str(s.u, 2000), t: str(s.t, 200) || "出典" })),
  find: (Array.isArray(n.find) ? n.find : []).filter((q) => typeof q === "string").slice(0, 6).map((q) => q.slice(0, 200)),
});

/* ---- 盤の配置 ---- */
const LOOKS = [{ r: 118, d: 0, o: 21, s: 1 }, { r: 86, d: 44, o: 14, s: 1.02 }, { r: 72, d: 36, o: 11, s: 1.06 }, { r: 68, d: 32, o: 9, s: 1.12 }, { r: 66, d: 26, o: 8, s: 1.16 }];
/** 何番目の玉が、内側から何番目の輪の何個目か（輪 n には 1 区画あたり n 個） */
export function ringOf(i) { let n = 1; while (i >= n) { i -= n; n++; } return { n, j: i }; }

export function layout(cards) {
  const placed = cards.filter((c) => c.done !== undefined).sort((a, b) => a.done - b.done || (a.id < b.id ? -1 : 1));
  const groups = GENRES.map((g, i) => {
    const mine = placed.filter((c) => c.g === i), subs = [...g.sub];
    for (const c of mine) if (!subs.includes(c.sub)) subs.push(c.sub);
    return { mine, subs, count: Object.fromEntries(subs.map((s) => [s, 0])), depth: 1 };
  });
  const slot = new Map();
  groups.forEach((g) => g.mine.forEach((c) => { const p = ringOf(g.count[c.sub]++); g.depth = Math.max(g.depth, p.n); slot.set(c.id, p); }));
  const max = Math.max(...groups.map((g) => g.depth)), look = { ...LOOKS[Math.min(max, LOOKS.length) - 1] };
  if (max > 5) look.d = 104 / (max - 1);            // 増えても隣のジャンルにはみ出さないように輪を詰める
  const pos = new Map();
  groups.forEach((g, i) => {
    g.x = CX + (GENRES[i].x - CX) * look.s; g.y = CY + (GENRES[i].y - CY) * look.s;
    g.r = look.r + (g.depth - 1) * look.d;
    const step = (Math.PI * 2) / g.subs.length;
    g.angle = (s) => s * step - Math.PI / 2;
    for (const c of g.mine) {
      const { n, j } = slot.get(c.id), t = g.angle(g.subs.indexOf(c.sub)) + ((j - (n - 1) / 2) * step) / n, r = look.r + (n - 1) * look.d;
      pos.set(c.id, { x: g.x + r * Math.cos(t), y: g.y + r * Math.sin(t), n });
    }
  });
  return { groups, look, pos, placed };
}
export const bend = (p, q) => {
  const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
  return `M${p.x} ${p.y}Q${mx + (CX - mx) * 0.22} ${my + (CY - my) * 0.22} ${q.x} ${q.y}`;
};

/* ---- Gemini のキー ---- */
/** 貼り付けで混じる空白・改行・引用符を取る */
export const cleanKey = (k) => String(k).replace(/[\s\u200b-\u200d\ufeff"'「」]/g, "");
/** 画面の省略表示を写したものなど、キーの形でなければ理由を返す */
export const isGitHubKey = (k) => /^(github_pat_|gh[a-z]_)/.test(k);
export function keyProblem(k) {
  if (isGitHubKey(k)) return "これはGitHubのキーです。Geminiのキー（AQ. か AIza で始まるもの）を貼ってください。";
  if (/…|\.\.\.|\*|•/.test(k)) return "途中が省略されたキーのようです。AI Studioのコピーボタンで、全部をコピーしてください。";
  if (!/^[\w.\-]+$/.test(k)) return "キーに使えない文字が入っています。コピーし直してください。";
  return k.length < 30 ? `キーが短すぎます（${k.length}文字）。途中で切れていないか確かめてください。` : "";
}
export const keyHint = (k) => (k.length > 12 ? `${k.slice(0, 3)}…${k.slice(-4)}（${k.length}文字）` : `${k.length}文字`);
/** Google が断った理由を、次にすることがわかる言葉にする */
export function keyError(status, reason, msg) {
  const code = `［${status} ${reason || "理由なし"}］`;
  if (/REFERRER|IP_ADDRESS|ANDROID|IOS/.test(reason)) return `このキーには、使える場所の制限がかかっています。制限のないキーを作ってください。${code}`;
  if (/SERVICE_BLOCKED|SERVICE_DISABLED/.test(reason)) return `このキーのプロジェクトでは、Gemini APIが使えない設定です。AI Studioで新しいプロジェクトを選んで作り直してください。${code}`;
  if (/ACCESS_TOKEN_TYPE_UNSUPPORTED|API_KEY_INVALID|CREDENTIALS_MISSING/.test(reason) || /not valid/i.test(msg)) return `Googleに「正しくないキー」と言われました。写し間違いか、消したキーかもしれません。コピーし直してください。${code}`;
  return `Googleにキーを断られました。${code}${String(msg).slice(0, 140)}`;
}

/* ---- AI の返事 ---- */
/** 【見出し】本文 の形を分ける。見出しがなければ全体を 1 つに */
export function sections(text) {
  const t = String(text).replace(/\*\*/g, "").replace(/^#+\s*/gm, "").trim(), out = [];
  const re = /【([^】\n]{1,20})】/g; let m, last = null, from = 0;
  while ((m = re.exec(t))) { if (last !== null || t.slice(0, m.index).trim()) out.push({ h: last || "", b: t.slice(from, m.index).trim() }); last = m[1]; from = re.lastIndex; }
  out.push({ h: last || "", b: t.slice(from).trim() });
  return out.filter((s) => s.b);
}
export function groundingOf(cand) {
  const g = cand?.groundingMetadata || {}, seen = new Set();
  const src = (g.groundingChunks || []).map((c) => ({ u: c.web?.uri, t: c.web?.title })).filter((s) => /^https:\/\//.test(s.u || "") && !seen.has(s.t || s.u) && seen.add(s.t || s.u));
  return cleanNote({ web: src.length > 0, src, find: g.webSearchQueries });
}
export function parseJson(text) {
  const s = String(text); const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
/** 整えた文を使う。空・短すぎ・長すぎ（要約や書き足しの疑い）なら元の文のまま */
export function tidied(raw, out, max) {
  const r = String(raw).trim(), t = typeof out === "string" ? out.trim() : "";
  return t && t.length <= max && t.length >= r.length * 0.4 && t.length <= r.length * 1.4 + 15 ? t : r;
}
/** 似ている候補を、実在する・まだつないでいない・断っていないものだけにする */
export function pickSimilar(list, id, state) {
  const ok = new Set(state.cards.filter((c) => c.done !== undefined && c.id !== id).map((c) => c.id));
  const used = new Set([...state.no, ...state.links.map((l) => pairKey(l.a, l.b))]), out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const b = String(s?.id || ""), r = str(s?.reason, 200).trim(), k = pairKey(id, b);
    if (!ok.has(b) || used.has(k) || !r) continue;
    used.add(k); out.push({ a: id, b, r });
    if (out.length === 3) break;
  }
  return out;
}
