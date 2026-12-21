import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import usePageMeta from "../hooks/usePageMeta";
import { fetchFromServers } from "../services/stashr";
import "../styles/design.css";

// A client's private design link: /design#<project code>. The ShineOne Estate header and the drawings, full screen.
// The options are uploaded in Stashr (ShineOne Estate Manager, "Client designs") and appear here by themselves.
const REFRESH_MS = 60000;
const MAX_ZOOM = 10;
const LOGO = `${process.env.PUBLIC_URL || ""}/logo192.png`;

/** The same logo and name as the website header (Layout.jsx). Not a link, so a stray tap cannot close the drawings. */
const Brand = () => <header className="dsn-brand"><img src={LOGO} alt="" width="48" height="48" /><div><span className="dsn-name">ShineOne Estate</span><small>Floor plan options</small></div></header>;

/** One drawing: pinch, wheel or double tap to zoom, drag to move. */
export function Drawing({ src, alt, onReady }) {
  const box = useRef(null), img = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current, fingers = new Map();
    let k = 1, x = 0, y = 0, gap = null, moved = 0, last = 0;
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight;
      x = Math.min(0, Math.max(w - w * k, x)); y = Math.min(0, Math.max(h - h * k, y));
      if (img.current) img.current.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    };
    const point = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const zoom = (f, [px, py]) => { const n = Math.min(MAX_ZOOM, Math.max(1, k * f)); x = px - (px - x) * (n / k); y = py - (py - y) * (n / k); k = n; draw(); };
    const down = (e) => {
      if (e.pointerType === "mouse" && e.button) return;
      if (!fingers.size) moved = 0;
      fingers.set(e.pointerId, point(e)); gap = null;
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    };
    const move = (e) => {
      const a = fingers.get(e.pointerId);
      if (!a) return;
      const b = point(e);
      fingers.set(e.pointerId, b);
      moved += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (fingers.size === 1) { x += b[0] - a[0]; y += b[1] - a[1]; draw(); return; }
      moved = 99;
      const [m, o] = [...fingers.values()], g = Math.hypot(m[0] - o[0], m[1] - o[1]) || 1, c = [(m[0] + o[0]) / 2, (m[1] + o[1]) / 2];
      if (gap) { x += c[0] - gap.c[0]; y += c[1] - gap.c[1]; zoom(g / gap.g, c); }
      gap = { g, c };
    };
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return;
      gap = null;
      if (e.type !== "pointerup" || moved > 8) return;
      const now = Date.now();
      if (now - last < 320) { last = 0; zoom(k > 1.01 ? 1 / k : 2.5, point(e)); } else last = now;
    };
    const wheel = (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), point(e)); };
    const on = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", up]];
    on.forEach(([t, f]) => el.addEventListener(t, f));
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("resize", draw);
    return () => { on.forEach(([t, f]) => el.removeEventListener(t, f)); el.removeEventListener("wheel", wheel); window.removeEventListener("resize", draw); };
  }, []);

  return (
    <div className="dsn-stage" ref={box} aria-busy={!ready && !failed}>
      {failed ? <p className="dsn-msg">This drawing could not be loaded. Check your internet and open the link again.</p>
        : <img ref={img} src={src} alt={alt} draggable={false} onLoad={() => { setReady(true); if (onReady) onReady(); }} onError={() => setFailed(true)} />}
      {!ready && !failed && <p className="dsn-msg dsn-wait">Loading the drawing…</p>}
    </div>
  );
}

export default function DesignPage() {
  usePageMeta({ title: "Design options | ShineOne Estate", description: "", path: "/design", noindex: true });
  const { slug } = useParams();
  const { hash } = useLocation();
  const code = (slug || decodeURIComponent(hash.slice(1))).trim().toLowerCase();
  const [options, setOptions] = useState(null);
  const [state, setState] = useState("loading");
  const [at, setAt] = useState(0);
  const [page, setPage] = useState(0);

  const load = useCallback(async (first) => {
    if (!/^[a-z0-9-]{3,60}$/.test(code)) { setState("none"); return; }
    try {
      const d = await fetchFromServers(`/public/shine/designs/${code}`);
      setOptions((cur) => (JSON.stringify(cur) === JSON.stringify(d.options) ? cur : d.options));
      setState("ok");
    } catch (e) { if (first) setState(/404/.test(e.message) ? "none" : "offline"); }   // later failures keep the drawings on screen
  }, [code]);

  useEffect(() => {
    setState("loading"); setOptions(null); setAt(0); setPage(0);
    load(true);
    const again = () => { if (!document.hidden) load(false); };
    const t = setInterval(again, REFRESH_MS);
    document.addEventListener("visibilitychange", again);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [load]);

  // Once the first drawing is on screen, fetch the others so that switching options is instant.
  const preload = () => (options || []).forEach((o) => (o.pages || []).forEach((u) => { new Image().src = u; }));

  if (state === "loading") return <main className="dsn" aria-busy="true"><Brand /></main>;
  const list = (options || []).filter((o) => Array.isArray(o.pages) && o.pages.length);
  if (!list.length) return <main className="dsn"><Brand /><p className="dsn-msg">{state === "offline" ? "The drawings could not be loaded. Check your internet and try again." : state === "none" ? "This link is not active. Please ask for a new one." : "The drawings will appear here soon."}</p></main>;
  const i = Math.min(at, list.length - 1), cur = list[i], p = Math.min(page, cur.pages.length - 1);

  return (
    <main className="dsn">
      <Brand />
      {list.length > 1 && (
        <nav className="dsn-tabs" aria-label="Design option">
          {list.map((o, n) => <button key={n} type="button" aria-pressed={n === i} onClick={() => { setAt(n); setPage(0); }}><b>Option {n + 1}</b>{o.name && <span>{o.name}</span>}</button>)}
        </nav>
      )}
      <Drawing key={cur.pages[p]} src={cur.pages[p]} alt={`Option ${i + 1}${cur.name ? ", " + cur.name : ""}`} onReady={preload} />
      {cur.pages.length > 1 && (
        <nav className="dsn-pages" aria-label="Page">
          {cur.pages.map((u, n) => <button key={u} type="button" aria-pressed={n === p} aria-label={`Page ${n + 1}`} onClick={() => setPage(n)}>{n + 1}</button>)}
        </nav>
      )}
    </main>
  );
}
