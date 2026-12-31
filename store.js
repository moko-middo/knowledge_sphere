// 保存先はこの端末のブラウザの中だけ。どこにも自動では送らない
import { empty, isGitHubKey, readState } from "./logic.js";
const KEY = "sphere.v1", META = "sphere.meta", BEFORE = "sphere.before", GEMINI = "sphere.geminiKey";
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return empty();
  const s = readState(get(KEY));
  if (!s) { localStorage.setItem("sphere.broken", text); return empty(); }   // 読めないデータは捨てずに残す
  return s;
}
export const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
export const isStoreKey = (k) => k === KEY;
export const meta = () => get(META) || {};
export const setMeta = (m) => localStorage.setItem(META, JSON.stringify({ ...meta(), ...m }));
export const keepBefore = (s) => localStorage.setItem(BEFORE, JSON.stringify(s));
export const before = () => readState(get(BEFORE));

// Gemini のキー。同じサイトの英語アプリで入れてあれば、それを読むだけ使う
const word = (k) => { const v = get(k); return typeof v === "string" ? v.trim() : ""; };
// 間違って入った GitHub のキーは、Google に送らないよう捨てる
if (isGitHubKey(word(GEMINI))) localStorage.removeItem(GEMINI);
export const ownKey = () => word(GEMINI);
export const geminiKey = () => ownKey() || word("speaking.geminiKey") || word("listening.geminiKey") || word("conversation.geminiKey");
export const setKey = (k) => (k.trim() ? localStorage.setItem(GEMINI, JSON.stringify(k.trim())) : localStorage.removeItem(GEMINI));
