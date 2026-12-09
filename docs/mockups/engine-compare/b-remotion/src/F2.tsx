import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import type { CSSProperties } from "react";

export type SB = {
  card: { name: string; tagline: string; stars: string; stars_today: string };
  command: string; log: string[]; result: { columns: string[]; rows: number }; badge: string;
};

const mono = 'ui-monospace, "SF Mono", Menlo, monospace';
const arrow = (s: string) => s.replace(/->/g, "→");
const out = { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Fades + slides in over `dur` frames from the start of whatever <Sequence> it sits in.
const useIn = (dur = 15, dy = 12): CSSProperties => {
  const p = interpolate(useCurrentFrame(), [0, dur], [0, 1], out);
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` };
};
const FadeIn = ({ children, style, dy }: { children: React.ReactNode; style?: CSSProperties; dy?: number }) =>
  <div style={{ ...style, ...useIn(15, dy) }}>{children}</div>;

const Typed = ({ text }: { text: string }) => {
  const f = useCurrentFrame();
  const n = Math.floor(interpolate(f, [0, 48], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const typing = n < text.length;
  return <>{text.slice(0, n)}<span style={{ display: "inline-block", width: 11, height: 22, background: "#6ee7a8",
    verticalAlign: -4, marginLeft: 2, opacity: typing ? 1 : (Math.floor(f / 15) % 2 ? 0.15 : 1) }} /></>;
};

const Row = ({ i, ring }: { i: number; ring?: boolean }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 11, stiffness: 160 } });     // physics overshoot, no maths
  const r = spring({ frame: f - 30 + i * 4.5, fps, config: { damping: 200 } });
  return <div style={{ ...row, opacity: Math.min(1, s * 2), transform: `scale(${0.85 + 0.15 * s})` }}>
    <span style={{ color: "#6ee7a8" }}>{i + 1}</span>
    <s style={{ ...bar, width: `${[78, 64, 71][i % 3]}%` }} /><s style={{ ...bar, width: 46 }} />
    {ring && <div style={{ position: "absolute", inset: "3px 6px", border: "2px solid #6f62f2", borderRadius: 8,
      boxShadow: "0 0 0 5px rgb(111 98 242 / .18)", opacity: r, transform: `scale(${1.06 - 0.06 * r})` }} />}
  </div>;
};

export const F2 = (sb: SB) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const pin = interpolate(f, [6, 21], [0, 1], out);
  const badge = spring({ frame: f - 156, fps, config: { damping: 10, stiffness: 140 } });
  return (
    <AbsoluteFill style={{ background: "#f6f6f3", color: "#2b2b2b",
      fontFamily: '-apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif' }}>
      <div style={mock}>MOCKUP · 2b</div>
      <FadeIn style={{ position: "absolute", left: 60, top: 44 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0, letterSpacing: "-.01em" }}>{sb.card.name}</h1>
        <p style={{ marginTop: 4, fontSize: 16, color: "#6b6b67" }}>{arrow(sb.card.tagline)}</p>
      </FadeIn>
      <Sequence from={5} layout="none">
        <FadeIn style={chip}>★ <b style={{ color: "#2b2b2b" }}>{sb.card.stars}</b>
          <em style={{ fontStyle: "normal", color: "#2f9e6a", marginLeft: 6 }}>{sb.card.stars_today}</em></FadeIn>
      </Sequence>

      <div style={{ ...term, opacity: pin, transform: `scale(${0.94 + 0.06 * pin})` }}>
        <div style={barS}>{[0, 1, 2].map((i) => <b key={i} style={dot} />)}
          <span style={{ flex: 1, textAlign: "center", fontSize: 12, color: "#8d929b", marginRight: 40 }}>zsh</span></div>
        <div style={{ padding: "22px 26px", color: "#d7dae0", fontSize: 19, lineHeight: 1.5, fontFamily: mono }}>
          <div><span style={{ color: "#6ee7a8" }}>$ </span>
            {f < 24 ? <Typed text="" /> : <Sequence from={24} layout="none"><Typed text={sb.command} /></Sequence>}</div>
          {sb.log.map((l, i) => (
            <Sequence key={i} from={Math.round(81 + i * 10.5)} layout="none">
              <FadeIn dy={8} style={{ color: "#8d929b", fontSize: 15 }}><i style={{ fontStyle: "normal", color: "#7d8390", marginRight: 8 }}>›</i>{l}</FadeIn>
            </Sequence>))}
          <Sequence from={105} layout="none"><Table sb={sb} /></Sequence>
        </div>
      </div>
      <div style={{ ...badgeS, opacity: Math.min(1, badge * 3), transform: `scale(${0.5 + 0.5 * badge})` }}>{arrow(sb.badge)}</div>
    </AbsoluteFill>
  );
};

const Table = ({ sb }: { sb: SB }) => {
  const p = interpolate(useCurrentFrame(), [0, 12], [0, 1], out);
  return <div style={{ marginTop: 16, border: "1px solid #3a3e45", borderRadius: 10, overflow: "hidden",
    transformOrigin: "0 0", opacity: p, transform: `scaleY(${0.6 + 0.4 * p})` }}>
    <div style={{ ...row, borderTop: 0, height: 36, background: "#26292e", color: "#8d929b", fontSize: 13 }}>
      {sb.result.columns.map((c) => <span key={c}>{c}</span>)}</div>
    {[...Array(sb.result.rows)].map((_, i) => (
      <Sequence key={i} from={Math.round(9 + i * 4.5)} layout="none"><Row i={i} ring={i === 0} /></Sequence>))}
  </div>;
};

const mock: CSSProperties = { position: "absolute", right: 18, top: 16, font: `600 10px/1 ${mono}`, letterSpacing: ".12em",
  color: "#b0503c", border: "1px solid #e3b5aa", padding: "4px 6px", borderRadius: 4 };
const chip: CSSProperties = { position: "absolute", right: 60, top: 58, fontSize: 13, color: "#555", background: "#fff",
  border: "1px solid #e6e6e2", borderRadius: 999, padding: "6px 12px" };
const term: CSSProperties = { position: "absolute", left: 60, top: 128, width: 840, height: 452, background: "#1e2024",
  borderRadius: 14, border: "1px solid #2c2f35", boxShadow: "0 12px 40px rgb(0 0 0 / .18)", overflow: "hidden",
  transformOrigin: "50% 60%" };
const barS: CSSProperties = { height: 32, display: "flex", alignItems: "center", gap: 7, padding: "0 14px",
  background: "#26292e", borderBottom: "1px solid #30333a" };
const dot: CSSProperties = { width: 10, height: 10, borderRadius: "50%", background: "#3c4048" };
const row: CSSProperties = { display: "grid", gridTemplateColumns: "60px 1fr 110px", alignItems: "center", height: 44,
  padding: "0 16px", borderTop: "1px solid #30333a", fontSize: 15, position: "relative" };
const bar: CSSProperties = { display: "block", height: 9, borderRadius: 5, background: "#3a3e45", textDecoration: "none" };
const badgeS: CSSProperties = { position: "absolute", right: 84, bottom: 34, background: "#6f62f2", color: "#fff",
  fontSize: 18, fontWeight: 650, padding: "10px 18px", borderRadius: 999, boxShadow: "0 8px 24px rgb(111 98 242 / .35)",
  transformOrigin: "80% 50%" };
