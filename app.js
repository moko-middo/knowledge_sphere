import { GENRES, cleanKey, cleanSub, keyHint, keyProblem, layout, pairKey, pickSimilar, readState, sections, shortTitle, tidied } from "./logic.js";
import * as store from "./store.js";
import * as ai from "./ai.js";
import { createBoard, esc } from "./board.js";

const $ = (i) => document.getElementById(i);
let S = store.load(), view = { m: "home" }, job = null, toastTimer = 0;   // job: 書く画面で開いているもの
const card = (i) => S.cards.find((c) => c.id === i), done = (c) => c.done !== undefined;
const pending = () => S.cards.filter((c) => !done(c)).sort((a, b) => b.at - a.at);
const linked = (a, b) => S.links.some((l) => pairKey(l.a, l.b) === pairKey(a, b));
const asks = () => S.asks.filter((q) => card(q.a) && card(q.b) && !linked(q.a, q.b) && !S.no.includes(pairKey(q.a, q.b)));
const subsNow = () => layout(S.cards).groups.map((g) => g.subs);
const btn = (act, t, c = "", data = "") => `<button type="button" data-act="${act}" class="${c}" ${data}>${t}</button>`;
const lines = (t) => esc(t).replace(/\n+/g, "<br>");
const board = createBoard($("svg"), (v) => go(v));

function save() { try { store.save(S); return true; } catch { toast("この端末に保存できませんでした。空き容量を確認してください"); return false; } }
function toast(t) { $("toast").textContent = t; if ($("toast").matches(":popover-open")) $("toast").hidePopover(); $("toast").showPopover(); clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").hidePopover(), 4500); }

/* ---- 盤の下の説明 ---- */
function go(v, fx) {
  if ((v.m === "card" && !(card(v.id) && done(card(v.id)))) || (v.m === "link" && !linked(v.a, v.b)) || (v.m === "ask" && !(card(v.a) && card(v.b)))) v = { m: "home" };
  view = v; panel(); board.show(S, view, fx);
}
const needsBackup = () => { const m = store.meta(); return S.cards.length > 0 && m.data !== sum() && Date.now() - (m.at || S.cards[0].at) > 6.5 * 864e5; };
const sum = () => { let h = 0; for (const c of JSON.stringify(S)) h = (h * 31 + c.codePointAt(0)) | 0; return h; };

function panel() {
  let h = ""; const n = asks().length, p = pending().length, total = S.cards.length - p;
  if (view.m === "home") {
    h = n ? `<h2>これと似てない？が${n}件あります</h2>` : total ? `<h2>${total}玉、${S.links.length}本のつながり</h2>` : `<h2>まだ、なにもない盤です</h2><p class="note">ニュースや人の話で「ん？」と思ったら、右上の New から。</p>`;
    h += `<div class="row">${n ? btn("ask", "見てみる", "go") : ""}${p ? btn("pending", `ひっかかり中 ${p}`) : ""}${total ? btn("list", "さがす") : btn("new", "ひっかかったことを書く", "go")}</div>`;
    const w = pending().filter((c) => c.sent).length; if (w) h += `<p class="note remind">${working ? "AIが整えています" : "AIの順番待ち"}：${w}件</p>`;
    if (needsBackup()) h += `<p class="note remind">しばらく控えを取っていません。${btn("share", "Googleドライブに保存")}</p>`;
  }
  if (view.m === "genre") {
    const g = layout(S.cards).groups[view.g], q = g.subs.map((s) => [s, g.count[s]]).sort((a, b) => b[1] - a[1]), no = q.filter((x) => !x[1]).map((x) => x[0]);
    h = `<h2>${GENRES[view.g].n}（${GENRES[view.g].ja}）${g.mine.length}玉</h2><p>${g.mine.length ? "くわしい：" + esc(q.filter((x) => x[1]).slice(0, 3).map((x) => x.join(" ")).join("、")) + (no.length ? "<br>まだ暗い：" + esc(no.join("、")) : "") : "まだ何もありません。"}</p><div class="row">${g.mine.length ? btn("list", "玉をならべて見る", "", `data-g="${view.g}"`) : ""}${btn("home", "全体に戻る")}</div>`;
  }
  if (view.m === "ask") h = `<h2>これと似てない？</h2><p><b>${esc(card(view.a).t)}</b> と <b>${esc(card(view.b).t)}</b><br>どちらも、${esc(view.r)}</p><details><summary>納得したことを見る</summary><p>${lines(card(view.a).a)}</p><p>${lines(card(view.b).a)}</p></details><div class="row">${btn("yes", "ホントだ！", "go")}${btn("no", "ちがうかな")}${btn("home", "あとで", "text")}</div>`;
  if (view.m === "link") {
    const l = S.links.find((x) => pairKey(x.a, x.b) === pairKey(view.a, view.b)), one = (i) => btn("card", esc(card(i).t), "", `data-id="${i}"`);
    h = `<h2>${view.now ? "つながった！" : "つながった理由"}</h2><p>どちらも、${esc(l.r)}</p><div class="row">${view.now && n ? btn("ask", "次を見る", "go") : ""}${one(l.a)}${one(l.b)}${btn("home", "全体に戻る")}${btn("cut", view.now ? "取り消す" : "線をはずす", "text")}</div>`;
  }
  if (view.m === "card") {
    const c = card(view.id), L = S.links.filter((l) => l.a === c.id || l.b === c.id);
    h = `<h2>${esc(c.t)}</h2><p class="note">${GENRES[c.g].n}＞${esc(c.sub)}　${new Date(c.done).toLocaleDateString("ja-JP")}</p><dl><dt>ひっかかった</dt><dd>${lines(c.q)}</dd><dt>こういうことだと納得した</dt><dd>${lines(c.a)}</dd></dl>`
      + (c.check ? `<p class="warn">ここは違うかも：${esc(c.check)}</p>` : "")
      + (c.notes?.length ? `<details><summary>調べた内容</summary>${c.notes.map(note).join("")}</details>` : "")
      + (L.length ? `<div class="links">${L.map((l) => { const o = l.a === c.id ? l.b : l.a; return btn("card", `<b>${esc(card(o).t)}</b>どちらも、${esc(l.r)}`, "", `data-id="${o}"`); }).join("")}</div>` : "")
      + `<div class="row">${btn("find", "似ている玉をさがす")}${btn("join", "自分でつなぐ")}${btn("edit", "直す")}${btn("home", "全体に戻る", "text")}</div>`;
  }
  $("panel").innerHTML = h; $("panel").scrollTop = 0;
}
const note = (n) => `<div class="found">${n.ask ? `<p class="q">${lines(n.ask)}</p>` : ""}${sections(n.text).map((s) => `${s.h ? `<h3>${esc(s.h)}</h3>` : ""}<p>${lines(s.b)}</p>`).join("")}`
  + (n.src.length ? `<p class="src">出典：${n.src.map((s) => `<a href="${esc(s.u)}" target="_blank" rel="noopener noreferrer">${esc(s.t)}</a>`).join("、")}</p>` : "")
  + (n.find.length ? `<p class="src">Googleで見る：${n.find.map((q) => `<a href="https://www.google.com/search?q=${encodeURIComponent(q)}" target="_blank" rel="noopener noreferrer">${esc(q)}</a>`).join("、")}</p>` : "")
  + (n.web ? "" : `<p class="warn">ネットで確かめていない答えです。新しい話は違っているかもしれません。</p>`) + "</div>";

/* ---- 書く画面 ---- */
function sheet(title, html) { $("sheetTitle").textContent = title; $("sheetBody").innerHTML = html; if (!$("sheet").open) $("sheet").showModal(); }
const closeSheet = () => $("sheet").open && $("sheet").close();
const open = (j) => $("sheet").open && job === j;
function write(id) { const c = card(id); job = { id, step: "write", busy: "", err: "", sent: !!c?.sent }; if (c?.sent) { delete c.sent; save(); } drawWrite(); if (!id) $("fq").focus(); }
function drawWrite() {
  const c = card(job.id) || { q: job.q || "", a: "", notes: [] }, wait = job.busy, had = c.notes?.length, dis = wait ? "disabled" : "";
  let h = `<label for="fq">ひっかかった</label><textarea id="fq" rows="2" maxlength="1000" placeholder="なんで？あやしい、と思ったこと">${esc(c.q)}</textarea>`;
  if (!had) h += `<div class="row">${btn("research", "調べる", "go", dis)}${btn("later", "あとで調べる", "", dis)}</div>`;
  if (wait) h += `<p class="busy" role="status">${wait}</p>`;
  if (job.err) h += `<p class="warn" role="alert">${esc(job.err)}${store.geminiKey() ? "" : " " + btn("settings", "設定をひらく")}</p>`;
  if (had) h += c.notes.map(note).join("") + `<label for="fm">もう少し聞く</label><div class="line"><input id="fm" maxlength="500" placeholder="それって誰が決めたの？" value="${esc(job.more || "")}">${btn("more", "聞く", "", dis)}</div>`;
  h += `<label for="fa">こういうことだと納得した</label><textarea id="fa" rows="4" maxlength="4000" placeholder="友だちに話すつもりで、自分の言葉で">${esc(c.a)}</textarea><div class="row">${btn("place", "盤に置く", had ? "go" : "", dis)}${job.sent ? btn("manual", "AIなしで置く", "", dis) : ""}${c.id ? btn("del", "消す", "text", dis) : ""}</div>`;
  const top = $("sheetBody").scrollTop; sheet("New", h); $("sheetBody").scrollTop = top;
}
/** 入力中の文字を保存する。まだ玉がなければここで作る */
function keep(make) {
  const q = $("fq")?.value.trim(), a = $("fa")?.value ?? ""; if (!job || job.step === "home" || q === undefined) return null;
  let c = card(job.id);
  if (!c && make && q) { c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q, a, t: shortTitle(q), at: Date.now() }; S.cards.push(c); job.id = c.id; }
  if (!c) return null;
  if (q) { if (!done(c)) c.t = shortTitle(q); c.q = q; }
  if (a.trim() || !done(c)) c.a = a;
  job.more = $("fm")?.value || ""; save(); return c;
}
async function research(question = "") {
  const j = job, c = keep(true); if (!c) { toast("ひっかかったことを書いてください"); return; }
  j.busy = "調べています…（30秒ほどかかることがあります）"; j.err = ""; drawWrite();
  try {
    const n = await ai.research(store.geminiKey(), c, question), now = card(c.id);
    if (now) { (now.notes ||= []).push(n); save(); } j.more = "";
  } catch (e) { j.err = e.message; }
  j.busy = ""; if (open(j)) { const more = j.err ? $("fm")?.value : ""; keep(); j.more = more || ""; drawWrite(); } else if (!j.err) toast("調べ終わりました。「ひっかかり中」にあります"); if (view.m === "home") panel();
}
/** 送るだけ。整える・置き場所を決めるのは裏で work() がやる */
function place() {
  const c = keep(true);
  if (!c) return toast("ひっかかったことを書いてください");
  if (!c.a.trim()) { $("fa").focus(); return toast("納得したことを、自分の言葉で一行だけ"); }
  if (!store.geminiKey()) return manual();
  c.sent = true; save(); job = null; closeSheet(); toast("受け取りました。AIが整えて盤に置きます"); work();
}
function manual() {
  const c = keep(true); if (!c?.a.trim()) return toast("納得したことを、自分の言葉で一行だけ");
  job = { id: c.id, step: "home" }; drawPlace(c, { t: c.t, g: 0, sub: "" });
}
/** 送った玉を開いて閉じただけなら、また順番に戻す */
function resend() { const c = job?.sent && card(job.id); if (c && !done(c) && c.a.trim()) { c.sent = true; save(); work(); } }
let working = false;
/** 送られた玉を順に整えて盤に置く。閉じたり圏外だったりで残ったものは、次に開いたときに続ける */
async function work() {
  if (working || !store.geminiKey()) return;
  working = true; const failed = new Set(); let c;
  while ((c = S.cards.find((x) => x.sent && !done(x) && !failed.has(x.id)))) {
    const { id, q, a } = c;
    try {
      const d = await ai.place(store.geminiKey(), c, S.cards, subsNow()), now = card(id), g = GENRES.findIndex((x) => x.n === d.genre);
      if (!now?.sent || done(now) || now.q !== q || now.a !== a) continue;   // 待つ間に開いた・書きかえた・消した
      if (g < 0) throw new ai.AIError("AIの返事を読み取れませんでした。", 502);
      const nq = tidied(q, d.q, 1000), na = tidied(a, d.a, 4000);
      if (nq !== q.trim() || na !== a.trim()) now.raw = { q, a };
      Object.assign(now, { q: nq, a: na, t: String(d.title || "").trim().slice(0, 20) || shortTitle(nq), g, sub: cleanSub(d.sub) || GENRES[g].sub[0], done: Date.now() });
      delete now.sent; now.check = String(d.check || "").trim().slice(0, 200); if (!now.check) delete now.check;
      S.asks.unshift(...pickSimilar(d.similar, id, S)); save();
      if (["home", "genre"].includes(view.m)) go(view, { lit: id }); else board.show(S, view);
      toast(`「${now.t}」を盤に置きました${now.check ? "。違うかもしれないところがあります" : ""}`);
    } catch (e) {
      failed.add(id); toast(`${e.message} 書いた内容は残っています。次に開いたときに続けます`);
      if ([0, 401, 429].includes(e.status)) break;
    }
  }
  working = false; if (view.m === "home") panel();
}
const tidyRow = () => job.raw ? `<span class="note">音声入力の乱れを整えました。</span>${btn("untidy", "元の文に戻す", "text")}` : btn("tidy", "文を整える");
const subOptions = (g, sub) => { const s = subsNow()[g]; if (sub && !s.includes(sub)) s.push(sub); return s.map((t) => `<option ${t === sub ? "selected" : ""}>${esc(t)}</option>`).join("") + '<option value="">新しい場所をつくる…</option>'; };
function drawPlace(c, p) {
  sheet(done(c) ? "直す" : "ここに置く？", (c.check ? `<p class="warn">ここは違うかも：${esc(c.check)}</p>` : "")
    + (done(c) ? "" : '<p class="note">AIなしで置きます。場所を選んでください。</p>')
    + `<label for="eq">ひっかかった</label><textarea id="eq" rows="2" maxlength="1000">${esc(c.q)}</textarea><label for="ea">こういうことだと納得した</label><textarea id="ea" rows="4" maxlength="4000">${esc(c.a)}</textarea><div class="row" id="tidyrow">${tidyRow()}</div><label for="ft">玉の名前</label><input id="ft" maxlength="20" value="${esc(p.t)}"><label for="fg">ジャンル</label><select id="fg">${GENRES.map((g, i) => `<option value="${i}" ${i === p.g ? "selected" : ""}>${g.n}（${g.ja}）</option>`).join("")}</select><label for="fs">その中のどこ？</label><select id="fs">${subOptions(p.g, p.sub)}</select><div id="newsub" hidden><label for="fn">新しい場所の名前</label><input id="fn" maxlength="24" placeholder="Tennis"></div><div class="row">${btn("put", done(c) ? "保存" : "ここに置く", "go")}${done(c) ? btn("del", "この玉を消す", "text") : btn("rewrite", "戻る", "text")}</div>`);
}
function put() {
  const c = card(job.id), sub = cleanSub($("fs").value || $("fn").value), first = c && !done(c); if (!c) return closeSheet();
  if (!sub) { $("fn").focus(); return toast("新しい場所の名前を書いてください"); }
  const q = $("eq").value.trim(), a = $("ea").value.trim(); if (!q || !a) return toast("ひっかかった・納得した、の両方が要ります"); c.q = q; c.a = a;
  if (job.raw) c.raw = job.raw; else delete c.raw; delete c.check; delete c.sent;
  Object.assign(c, { t: $("ft").value.trim() || shortTitle(c.q), g: +$("fg").value, sub });
  if (first) { c.done = Date.now(); }
  save(); job = null; closeSheet(); go({ m: "card", id: c.id }, { lit: c.id });
}

/* ---- さがす・つなぐ ---- */
function list(kind, opt = {}) {
  const title = { all: "さがす", pending: "ひっかかり中", join: "どれとつなぐ？" }[kind];
  job = { step: "home", list: kind, ...opt };
  sheet(title, (kind === "pending" ? "" : `<input id="find" type="search" placeholder="ことばでさがす" aria-label="ことばでさがす">`) + '<div class="links" id="hits"></div>'); hits();
}
function hits() {
  const w = ($("find")?.value || "").trim().toLowerCase(), k = job.list, src = k === "pending" ? pending() : S.cards.filter((c) => done(c) && c.id !== job.from && (job.g === undefined || c.g === job.g) && !(k === "join" && linked(c.id, job.from))).sort((a, b) => b.done - a.done);
  const m = src.filter((c) => !w || [c.t, c.q, c.a, c.sub, GENRES[c.g]?.ja, GENRES[c.g]?.n].join(" ").toLowerCase().includes(w));
  $("hits").innerHTML = m.map((c) => btn(k === "pending" ? "resume" : k === "join" ? "joinwith" : "card", `<b>${esc(k === "pending" ? c.q : c.t)}</b>${k === "pending" ? c.sent ? "送信ずみ。AIが整えて置きます" : (c.notes?.length ? "調べた。あとは納得を書くだけ" : "まだ調べていない") : esc(c.a.slice(0, 60))}`, "", `data-id="${c.id}"`)).join("") || '<p class="note">見つかりません。</p>';
}

/* ---- 設定・控え ---- */
function settings() {
  job = { step: "home" }; const m = store.meta(), own = store.ownKey();
  sheet("設定", `<h3>データの控え</h3><p class="note">玉はこの端末のブラウザの中だけにあります。ブラウザのデータを消すと一緒に消えるので、ときどきドライブに控えを送ってください。最後に送った日：${m.at ? new Date(m.at).toLocaleDateString("ja-JP") : "まだ"}</p><div class="row">${btn("share", "Googleドライブに保存", "go")}${btn("import", "ファイルから戻す")}${store.before() ? btn("undo", "戻す前の状態にする", "text") : ""}</div>
<h3>Geminiのキー</h3><p class="note">${own ? "このアプリ用のキーを使っています。" : store.geminiKey() ? "英語のアプリで入れたキーを使っています。" : "まだありません。"}${store.geminiKey() ? `いま使うキー：${esc(keyHint(store.geminiKey()))}。` : ""}キーは控えのファイルには入りません。調べるときは、書いた内容がGoogleのAIに送られます。</p><label for="key">${own || store.geminiKey() ? "別のキーにするとき" : "キー"}</label><div class="line"><input id="key" class="secret" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="コピーしたキーを貼る">${btn("setkey", "保存")}</div><div class="row">${btn("ping", "使えるか確かめる")}${own ? btn("delkey", "キーを消す", "text") : ""}</div><p id="keymsg" class="warn" role="alert"></p>`);
}
/** 欄に貼ってあるキーを保存する。形がおかしければ理由を出して false */
function takeKey() {
  const k = cleanKey($("key").value); if (!k) return true;
  const bad = keyProblem(k); if (bad) { $("keymsg").textContent = bad; return false; }
  store.setKey(k); settings(); work(); return true;
}
async function share() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0"), name = `sphere-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
  const file = new File([JSON.stringify({ ...S, savedAt: d.toISOString() })], name, { type: "text/plain" }), s = sum(), sent = () => { store.setMeta({ at: Date.now(), data: s }); if ($("sheet").open) settings(); else panel(); };
  if (!navigator.canShare?.({ files: [file] })) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    sent(); return toast("この端末では共有できないので、ダウンロードに保存しました");
  }
  const t = document.title; document.title = name;   // ドライブがページ名をファイル名に使うことがあるため
  try { await navigator.share({ files: [file], title: name, text: name }); sent(); toast("送りました"); }
  catch (e) { if (e.name !== "AbortError") toast("送れませんでした：" + e.message); }
  finally { setTimeout(() => { document.title = t; }, 3000); }
}
$("file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  let d = null; try { d = readState(JSON.parse(await f.text())); } catch { /* 下で知らせる */ }
  if (!d) return toast("このアプリの控えではないようです");
  if (!confirm(`控え（${d.cards.length}件）で、いまのデータ（${S.cards.length}件）を置き換えますか？`)) return;
  store.keepBefore(S); S = d; save(); closeSheet(); go({ m: "home" }); toast("戻しました");
});

/* ---- 操作 ---- */
const ACT = {
  new: () => write(), home: () => go({ m: "home" }), settings: () => { keep(); resend(); settings(); }, share, list: (d) => list("all", d.g === undefined ? {} : { g: +d.g }), pending: () => list("pending"),
  ask: () => { const q = asks()[0]; go(q ? { m: "ask", ...q } : { m: "home" }); },
  yes() { const { a, b, r } = view; S.links.push({ a, b, r, at: Date.now() }); S.asks = asks(); save(); go({ m: "link", a, b, now: 1 }, { link: a + b, lit: a + "|" + b }); },
  no() { S.no.push(pairKey(view.a, view.b)); S.asks = asks(); save(); ACT.ask(); },
  cut() { const k = pairKey(view.a, view.b); S.links = S.links.filter((l) => pairKey(l.a, l.b) !== k); save(); go({ m: "home" }); },
  card: (d) => { closeSheet(); go({ m: "card", id: d.id }); }, resume: (d) => write(d.id),
  edit() { const c = card(view.id); job = { id: c.id, step: "home", raw: c.raw || null }; drawPlace(c, c); },
  async find(d, b) {
    const id = view.id; b.disabled = true; b.textContent = "さがしています…";
    try { const r = await ai.similar(store.geminiKey(), card(id), S.cards); if (!card(id)) return; const q = pickSimilar(r.similar, id, S); S.asks = [...q, ...asks().filter((x) => !q.some((y) => pairKey(x.a, x.b) === pairKey(y.a, y.b)))]; save(); if (view.m === "card" && view.id === id) { if (q.length) go({ m: "ask", ...q[0] }); else { panel(); toast("いまは似ている玉がありません"); } } }
    catch (e) { toast(e.message); if (view.m === "card") panel(); }
  },
  join: () => list("join", { from: view.id }),
  joinwith(d) { const a = job.from; job = { step: "home", a, b: d.id }; sheet("どこが似てる？", `<p><b>${esc(card(a).t)}</b> と <b>${esc(card(d.id).t)}</b></p><label for="why">どちらも、</label><input id="why" maxlength="200" placeholder="人が減って、お金が重くなった話"><div class="row">${btn("joinok", "つなぐ", "go")}</div>`); $("why").focus(); },
  joinok() { const { a, b } = job, r = $("why").value.trim(); if (!r) return toast("似ているところを一言だけ"); if (!linked(a, b)) S.links.push({ a, b, r, at: Date.now() }); S.asks = asks(); save(); closeSheet(); go({ m: "link", a, b, now: 1 }, { link: a + b, lit: a + "|" + b }); },
  research: () => research(), more: () => { const q = $("fm").value.trim(); if (q) research(q); },
  later() { if (!keep(true)) return toast("ひっかかったことを書いてください"); job.sent = false; closeSheet(); toast("「ひっかかり中」に入れました"); },
  place, manual, put, rewrite: () => { const c = card(job.id); c.q = $("eq").value.trim() || c.q; c.a = $("ea").value.trim() || c.a; save(); write(c.id); },
  async tidy(d, b) {
    if (!store.geminiKey()) return toast("設定でGeminiのキーを入れてください");
    const j = job, q = $("eq").value, a = $("ea").value, here = () => open(j) && b.isConnected; if (!q.trim() || !a.trim()) return toast("ひっかかった・納得した、の両方が要ります");
    b.disabled = true; b.textContent = "整えています…";
    try {
      const r = await ai.tidy(store.geminiKey(), { ...card(j.id), q, a }); if (!here()) return;
      if ($("eq").value !== q || $("ea").value !== a) toast("途中で書きかえたので、整えずに残しました");
      else {
        const nq = tidied(q, r.q, 1000), na = tidied(a, r.a, 4000);
        if (nq === q.trim() && na === a.trim()) toast("直すところはありませんでした"); else { j.raw = { q, a }; $("eq").value = nq; $("ea").value = na; }
      }
    } catch (e) { toast(e.message); }
    if (here()) $("tidyrow").innerHTML = tidyRow();
  },
  untidy() { $("eq").value = job.raw.q; $("ea").value = job.raw.a; job.raw = null; $("tidyrow").innerHTML = tidyRow(); },
  del() { const i = job.id, c = card(i); if (!confirm(`「${c.t}」を消しますか？つながりも消えます。`)) return; S.cards = S.cards.filter((x) => x.id !== i); const has = (l) => l.a === i || l.b === i; S.links = S.links.filter((l) => !has(l)); S.asks = S.asks.filter((l) => !has(l)); S.no = S.no.filter((k) => !k.split("|").includes(i)); save(); job = null; closeSheet(); go({ m: "home" }); },
  import: () => $("file").click(), undo() { const b = store.before(); if (b && confirm(`戻す前の状態（${b.cards.length}件）にしますか？`)) { store.keepBefore(S); S = b; save(); closeSheet(); go({ m: "home" }); } },
  setkey() { if ($("key").value.trim() && takeKey()) toast("保存しました"); }, delkey() { store.setKey(""); settings(); },
  async ping() { if (!takeKey()) return; if (!store.geminiKey()) { $("keymsg").textContent = "先にキーを貼ってください。"; return; } const b = $("sheetBody").querySelector("[data-act=ping]"), msg = $("keymsg"); msg.textContent = ""; b.disabled = true; b.textContent = "確かめています…"; try { await ai.ping(store.geminiKey()); toast("使えます"); } catch (e) { msg.textContent = e.message; } b.disabled = false; b.textContent = "使えるか確かめる"; },
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) ACT[b.dataset.act](b.dataset, b); });
$("sheetBody").addEventListener("input", (e) => {
  if (e.target.id === "find") hits();
  if (job?.step === "write" && ["fq", "fa"].includes(e.target.id)) keep();
  if (e.target.id === "fg") $("fs").innerHTML = subOptions(+e.target.value, "");
  if (["fg", "fs"].includes(e.target.id)) $("newsub").hidden = $("fs").value !== "";
});
$("sheetBody").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.target.tagName === "INPUT") { e.preventDefault(); const next = { fm: "more", key: "setkey", why: "joinok" }[e.target.id]; if (next) ACT[next](); } });
$("sheet").addEventListener("close", () => { if (job?.step === "write") { keep(true); resend(); } job = null; panel(); });
$("sheetX").onclick = closeSheet;
$("zin").onclick = () => board.zoom(1.35); $("zout").onclick = () => board.zoom(1 / 1.35); $("zall").onclick = () => go({ m: "home" });
addEventListener("storage", (e) => { if (store.isStoreKey(e.key)) { S = store.load(); go(view); } });
addEventListener("online", work); document.addEventListener("visibilitychange", () => { if (!document.hidden) work(); });
navigator.storage?.persist?.().catch(() => {});
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
go({ m: "home" });
work();
