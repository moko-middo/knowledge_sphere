// 盤を描く・動かす。何が押されたかだけを app.js に伝える
import { GENRES, bend, layout } from "./logic.js";
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

export function createBoard(svg, onPick) {
  const world = svg.querySelector("#world"), P = new Map();
  let S = { cards: [], links: [] }, V = { m: "home" }, L = layout([]), cam = { x: 0, y: 0, k: 0.4 }, anim = 0, born = "", lit = "", moved = 0, down = null, timer = 0;

  const near = (id) => S.links.filter((l) => l.a === id || l.b === id).map((l) => (l.a === id ? l.b : l.a));
  const focus = () => (V.m === "card" ? [V.id, ...near(V.id)] : V.m === "ask" || V.m === "link" ? [V.a, V.b] : null);
  const far = () => L.placed.length > 100 || S.links.length > 45;

  function draw() {
    const f = focus(), gv = V.m === "genre" ? V.g : -1, { look, groups, pos, placed } = L, card = new Map(placed.map((c) => [c.id, c]));
    const show = (c) => (f ? f.includes(c.id) : gv < 0 || c.g === gv), deg = new Map();
    for (const l of S.links) for (const i of [l.a, l.b]) deg.set(i, (deg.get(i) || 0) + 1);
    let h = groups.map((g) => `<path class="track" d="M500 510L${g.x} ${g.y}"/>`).join("") + '<circle class="slot" cx="500" cy="510" r="9"/>';
    groups.forEach((g) => {
      const n = g.mine.length;
      if (n) h += `<circle cx="${g.x}" cy="${g.y}" r="${g.r + 45}" fill="url(#glow)" opacity="${Math.min(0.95, 0.16 + Math.sqrt(n) * 0.11)}"/>`;
      for (let q = 0; q < g.depth; q++) h += `<circle class="track" cx="${g.x}" cy="${g.y}" r="${look.r + q * look.d}"/>`;
      if (look.o > 11) g.subs.forEach((_, s) => { const a = g.angle(s); h += `<circle class="slot" cx="${g.x + look.r * Math.cos(a)}" cy="${g.y + look.r * Math.sin(a)}" r="${look.o * 0.36}"/>`; });
    });
    if (far() && !f) {                              // 多いときは、ジャンル同士の帯にまとめる
      const sum = {};
      for (const l of S.links) { const a = card.get(l.a).g, b = card.get(l.b).g; if (a === b || (gv >= 0 && a !== gv && b !== gv)) continue; const k = [a, b].sort().join(); sum[k] = (sum[k] || 0) + 1; }
      h += Object.entries(sum).map(([k, n]) => { const [a, b] = k.split(","); return `<path class="beam" d="${bend(groups[a], groups[b])}" stroke-width="${Math.min(16, 1 + n * 1.5)}"/>`; }).join("");
    } else h += S.links.map((l, i) => {
      const a = card.get(l.a), b = card.get(l.b), d = bend(pos.get(l.a), pos.get(l.b));
      const on = f ? (V.m === "card" ? l.a === V.id || l.b === V.id : l.a === V.a && l.b === V.b) : gv < 0 || a.g === gv || b.g === gv;
      if (!on && far()) return "";
      return `<g class="link ${on ? "" : "dim"} ${!f && S.links.length > 10 ? "thin" : ""} ${born === l.a + l.b ? "new" : ""}" data-link="${i}" tabindex="0" role="button" aria-label="${esc(a.t + "と" + b.t + "のつながり")}"><path class="g" pathLength="1" d="${d}"/><path class="l" pathLength="1" d="${d}"/><path class="hit" d="${d}"/></g>`;
    }).join("");
    if (V.m === "ask") h += `<path class="ask" d="${bend(pos.get(V.a), pos.get(V.b))}"/>`;
    h += placed.map((c) => {
      const p = pos.get(c.id), on = show(c), r = f && on ? Math.max(look.o, 13) : look.o, d = deg.get(c.id) || 0;
      const name = on && (f || (look.o > 11 && cam.k > 0.8) || (gv >= 0 && groups[gv].mine.length < 13));
      return `<g class="node ${on ? "" : "dim"}" data-card="${c.id}" tabindex="0" role="button" aria-label="${esc(c.t)}">${d ? `<circle cx="${p.x}" cy="${p.y}" r="${r * (1.5 + Math.min(d, 6) * 0.22)}" fill="url(#glow)"/>` : ""}<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#0c1315"/><circle class="orb" cx="${p.x}" cy="${p.y}" r="${r}" fill="url(#orb)" opacity="${Math.min(1, 0.62 + d * 0.13)}"/>${name ? `<text class="cname" x="${p.x}" y="${p.y + r + 16 / cam.k}">${esc(c.t)}</text>` : ""}</g>`;
    }).join("");
    h += groups.map((g, i) => {
      const quiet = f || (gv >= 0 && gv !== i);
      const subs = gv !== i ? "" : g.subs.map((t, s) => { const a = g.angle(s), R = g.r + look.o + (g.mine.length < 13 ? 34 : 20) / cam.k; return `<text class="sub" x="${g.x + (R + 10 / cam.k) * Math.cos(a)}" y="${g.y + R * Math.sin(a) + 5 / cam.k}">${esc(t)}</text>`; }).join("");
      return `<g ${quiet ? 'opacity=".35"' : ""} data-hub="${i}" tabindex="0" role="button" aria-label="${GENRES[i].n} ${GENRES[i].ja}"><text class="gname" x="${g.x}" y="${g.y - 1 / cam.k}">${GENRES[i].n}</text><text class="gst" x="${g.x}" y="${g.y + 15 / cam.k}">${g.mine.length || "–"}</text></g>${subs}`;
    }).join("");
    lit.split("|").filter((i) => pos.has(i)).forEach((id, i) => { const p = pos.get(id); h += `<circle class="pulse ${i ? "b" : ""}" cx="${p.x}" cy="${p.y}" r="26"/>`; });
    world.innerHTML = h; put();
  }
  function put() { world.setAttribute("transform", `translate(${cam.x} ${cam.y}) scale(${cam.k})`); svg.style.setProperty("--k", cam.k); }
  function goal() {
    const w = svg.clientWidth, h = Math.max(60, svg.clientHeight - 62), f = focus(), { look: l, groups } = L;
    const R = Math.max(...groups.map((g) => g.r)) + l.o + 8;
    let x0 = 500 - 350 * l.s - R, x1 = 500 + 350 * l.s + R, y0 = 510 - 360 * l.s - R, y1 = 510 + 360 * l.s + R, max = 1.4;
    if (f) { const p = f.map((i) => L.pos.get(i)), X = p.map((q) => q.x), Y = p.map((q) => q.y); x0 = Math.min(...X) - 95; x1 = Math.max(...X) + 95; y0 = Math.min(...Y) - 60; y1 = Math.max(...Y) + 85; max = 1.15; }
    if (V.m === "genre") { const g = groups[V.g]; x0 = g.x - g.r - 80; x1 = g.x + g.r + 80; y0 = g.y - g.r - 65; y1 = g.y + g.r + 65; max = 2; }
    const k = Math.max(0.15, Math.min(max, w / (x1 - x0), h / (y1 - y0)));
    return { k, x: w / 2 - ((x0 + x1) / 2) * k, y: 6 + h / 2 - ((y0 + y1) / 2) * k };
  }
  function fly(fast) {
    cancelAnimationFrame(anim); const a = { ...cam }, b = goal(), t0 = performance.now();
    if (fast || calm()) { cam = b; draw(); return; }
    const step = (t) => {
      const u = Math.min(1, Math.max(0, (t - t0) / 420)), e = 1 - (1 - u) ** 3;
      cam = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
      if (u < 1) { put(); anim = requestAnimationFrame(step); } else draw();
    };
    anim = requestAnimationFrame(step);
  }
  function zoom(m, x = svg.clientWidth / 2, y = svg.clientHeight / 2) { cancelAnimationFrame(anim); const k = Math.max(0.15, Math.min(2.6, cam.k * m)), r = k / cam.k; cam = { k, x: x - (x - cam.x) * r, y: y - (y - cam.y) * r }; draw(); }

  function hit(el, p) {
    if (p && el?.closest?.("svg")) {
      const w = { x: (p.x - cam.x) / cam.k, y: (p.y - cam.y) / cam.k }, dist = (q) => Math.hypot(q.x - w.x, q.y - w.y);
      const g = L.groups.map((q, i) => [dist(q), i, q]).sort((a, b) => a[0] - b[0])[0], wide = V.m !== "genre" && !focus() && L.look.o < 12;
      if (g[0] < L.look.r * 0.72 || (wide && g[0] < g[2].r)) return onPick({ m: "genre", g: g[1] });
      const c = L.placed.map((q) => [dist(L.pos.get(q.id)), q.id]).sort((a, b) => a[0] - b[0])[0];
      if (c && (c[0] * cam.k < 22 || c[0] < L.look.o)) return onPick({ m: "card", id: c[1] });
    }
    const t = el?.closest?.("[data-card],[data-link],[data-hub]"); if (!t) return;
    if (t.dataset.card) onPick({ m: "card", id: t.dataset.card });
    else if (t.dataset.hub) onPick({ m: "genre", g: +t.dataset.hub });
    else { const l = S.links[t.dataset.link]; if (l) onPick({ m: "link", a: l.a, b: l.b }); }
  }
  const at = (e) => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  svg.addEventListener("pointerdown", (e) => { cancelAnimationFrame(anim); if (!P.size) { moved = 0; down = e.target; } P.set(e.pointerId, at(e)); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener("pointermove", (e) => {
    const o = P.get(e.pointerId); if (!o) return; const n = at(e);
    if (P.size === 1) { moved += Math.hypot(n.x - o.x, n.y - o.y); if (moved > 6) { cam.x += n.x - o.x; cam.y += n.y - o.y; put(); } }
    else { moved = 99; const q = [...P].find(([i]) => i !== e.pointerId)[1], m = Math.hypot(n.x - q.x, n.y - q.y) / Math.max(1, Math.hypot(o.x - q.x, o.y - q.y)), k = Math.max(0.15, Math.min(2.6, cam.k * m)), r = k / cam.k; cam = { k, x: q.x - (q.x - cam.x) * r, y: q.y - (q.y - cam.y) * r }; put(); }
    P.set(e.pointerId, n);
  });
  const up = (e) => { if (!P.delete(e.pointerId) || P.size) return; if (e.type === "pointerup" && moved <= 6) hit(down, at(e)); else draw(); };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(e.target); } });
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  new ResizeObserver(() => { if (!born && svg.clientWidth) fly(true); }).observe(svg);

  return {
    zoom,
    /** state と見たいものを渡して描き直す。fx.link / fx.card は光らせる相手 */
    show(state, view, fx = {}) {
      S = state; V = view; L = layout(S.cards);
      clearTimeout(timer); born = fx.link || ""; lit = fx.lit || "";
      if (born) { cancelAnimationFrame(anim); cam = goal(); draw(); } else fly();
      if (born || lit) timer = setTimeout(() => { born = lit = ""; }, 2300);
    },
  };
}
