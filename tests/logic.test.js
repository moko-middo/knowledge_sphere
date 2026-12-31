import test from "node:test";
import assert from "node:assert/strict";
import { GENRES, cleanKey, keyError, keyProblem, empty, layout, pairKey, parseJson, pickSimilar, readState, ringOf, sections, groundingOf, shortTitle, tidied } from "../logic.js";
const c = (id, more = {}) => ({ id, q: "なんで？", a: "こういうこと", t: id, at: 1, g: 0, sub: "Law", done: 1, ...more });

test("控えを書き出して読むと同じに戻る", () => {
  const s = { ...empty(), cards: [c("a"), c("b", { g: 7, sub: "Tennis" }), { id: "p", q: "まだ", a: "", t: "まだ", at: 2 }], links: [{ a: "a", b: "b", r: "似てる", at: 3 }] };
  assert.deepEqual(readState(JSON.parse(JSON.stringify(s))), s);
});
test("AIの順番待ちと、整える前の文は控えに残る", () => {
  const s = { ...empty(), cards: [c("a", { check: "違うかも", raw: { q: "x", a: "y" } }), { id: "p", q: "まだ", a: "書いた", t: "まだ", at: 2, sent: true }] };
  assert.deepEqual(readState(JSON.parse(JSON.stringify(s))), s);
});
test("違う形式は null、壊れた部分だけ捨てる", () => {
  for (const x of [null, [], {}, { app: "todolist", v: 1, cards: [], links: [] }]) assert.equal(readState(x), null);
  const s = readState({ ...empty(), cards: [c("a"), c("a"), c('x"><img>'), c("z", { g: 99 }), 3], links: [{ a: "a", b: "none", r: "" }, { a: "a", b: "a" }], no: ["a|none"] });
  assert.deepEqual(s.cards.map((x) => [x.id, x.done]), [["a", 1], ["z", undefined]]);
  assert.equal(s.links.length + s.no.length, 0);
});
test("出典は https だけ", () => {
  const n = readState({ ...empty(), cards: [c("a", { notes: [{ text: "x", src: [{ u: "javascript:alert(1)", t: "x" }, { u: "https://a.jp", t: "A" }] }] })] }).cards[0].notes[0];
  assert.deepEqual(n.src, [{ u: "https://a.jp", t: "A" }]);
});
test("輪には内側から 1・2・3…個ずつ入る", () => assert.deepEqual([0, 1, 2, 3, 5, 6].map((i) => Object.values(ringOf(i)).join()), ["1,0", "2,0", "2,1", "3,0", "3,2", "4,0"]));
test("400玉でも、玉が重ならず場所が決まる", () => {
  const cards = Array.from({ length: 400 }, (_, i) => c("c" + i, { g: i % 8, sub: GENRES[i % 8].sub[(i >> 3) % 6], done: i })), { pos, look } = layout(cards), P = [...pos.values()];
  assert.equal(P.length, 400);
  for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) > look.o, `${i},${j}`);
});
test("AIの返事を読む", () => {
  assert.deepEqual(sections("**【ひとことで】** これ\n【なぜ】\nあれ"), [{ h: "ひとことで", b: "これ" }, { h: "なぜ", b: "あれ" }]);
  assert.deepEqual(sections("見出しなし"), [{ h: "", b: "見出しなし" }]);
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 }); assert.equal(parseJson("だめ"), null);
  const g = groundingOf({ groundingMetadata: { webSearchQueries: ["利上げ"], groundingChunks: [{ web: { uri: "https://x", title: "nhk" } }, { web: { uri: "https://y", title: "nhk" } }] } });
  assert.deepEqual([g.web, g.src.length, g.find], [true, 1, ["利上げ"]]); assert.equal(groundingOf({}).web, false);
});
test("似ている候補は、ない玉・自分・つないだ・断ったものを除いて3つまで", () => {
  const s = { ...empty(), cards: "abcdefgh".split("").map((i) => c(i)), links: [{ a: "b", b: "a", r: "" }], no: [pairKey("a", "c")] };
  assert.deepEqual(pickSimilar(["zz", "a", "b", "c", "d", "d", "e", "f", "g"].map((id) => ({ id, reason: "同じ話" })), "a", s).map((x) => x.b), ["d", "e", "f"]);
  assert.deepEqual(pickSimilar(null, "a", s), []);
});
test("整えた文は、空・要約・書き足しなら使わない", () => {
  const raw = "えっとなんか金利がさ上がると円がたかくなるってことかなと";
  assert.equal(tidied(raw, " 金利が上がると、円が高くなるってことかなと。 ", 4000), "金利が上がると、円が高くなるってことかなと。");
  for (const x of [undefined, "", "金利の話", raw.repeat(3)]) assert.equal(tidied(raw, x, 4000), raw);
  assert.equal(tidied("あいう", "あいうえ", 3), "あいう");
});
test("名前は12字まで", () => assert.equal(shortTitle("あ".repeat(13)), "あ".repeat(12) + "…"));
test("キーは AQ. でも AIza でも通し、切れたものは断る", () => {
  assert.equal(cleanKey(' "AQ.Ab8\n RN6" '), "AQ.Ab8RN6");
  assert.equal(keyProblem("AQ." + "a-_9".repeat(12)), ""); assert.equal(keyProblem("AIza" + "x".repeat(35)), "");
  assert.match(keyProblem("github_pat_" + "x".repeat(82)), /GitHub/);
  assert.match(keyProblem("AQ.Ab8...x9Qk"), /省略/); assert.match(keyProblem("AQ.Ab8"), /短すぎ/);
  assert.match(keyError(401, "ACCESS_TOKEN_TYPE_UNSUPPORTED", ""), /正しくないキー/); assert.match(keyError(403, "", "Denied"), /403.*Denied/);
});
