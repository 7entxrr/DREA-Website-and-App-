"use client";
import { useCallback, useId, useMemo, useRef, useState } from "react";

/* Small dependency-free SVG charts. One y-axis each, thin marks, recessive grid,
   hover tooltip on every chart. Text uses text tokens, never the series colour. */

export interface Pt {
  x: number; // epoch sec or index
  y: number;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const p = Math.abs(min) || 1;
    min -= p;
    max += p;
  }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(10));
  return out;
}

/** Real pixel width of the chart box, so text stays 11px on phones and desktops alike. */
function useWidth(fallback = 640): [(el: HTMLDivElement | null) => void, number] {
  const [w, setW] = useState(fallback);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    const update = () => {
      const cw = Math.round(el.getBoundingClientRect().width);
      if (cw > 0) setW(cw);
    };
    update();
    ro.current = new ResizeObserver(update);
    ro.current.observe(el);
  }, []);
  return [ref, w];
}

function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000) return `${(v / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1).replace(/\.0$/, "");
  return v.toFixed(2).replace(/\.?0+$/, "") || "0";
}

/** Line + soft area (single series). Crosshair + tooltip on hover. */
export function AreaChart({
  data,
  height = 220,
  color = "var(--color-accent)",
  formatY,
  formatX,
  emptyText = "No data",
  zeroLine = true,
}: {
  data: Pt[];
  height?: number;
  color?: string;
  formatY: (v: number) => string;
  formatX: (x: number) => string;
  emptyText?: string;
  zeroLine?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, W] = useWidth();
  const H = W < 500 ? Math.min(height, 190) : height;
  const pad = { l: 44, r: 12, t: 12, b: 26 };

  const g = useMemo(() => {
    if (data.length === 0) return null;
    const xs = data.map((d) => d.x);
    const ys = data.map((d) => d.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
    const ticks = niceTicks(Math.min(0, ...ys), Math.max(0, ...ys));
    const y0 = ticks[0];
    const y1 = ticks[ticks.length - 1];
    const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
    const sy = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
    const line = data.map((d, i) => `${i ? "L" : "M"}${sx(d.x).toFixed(1)},${sy(d.y).toFixed(1)}`).join("");
    const area = `${line}L${sx(data[data.length - 1].x).toFixed(1)},${sy(y0)}L${sx(data[0].x).toFixed(1)},${sy(y0)}Z`;
    const fr = W < 500 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
    const xt = fr.map((f) => x0 + f * (x1 - x0));
    return { sx, sy, line, area, ticks, xt, y0 };
  }, [data, W, H, pad.l, pad.r, pad.t, pad.b]);

  if (!g)
    return (
      <div ref={wrapRef} className="grid place-items-center text-sm text-muted" style={{ height: H }}>
        {emptyText}
      </div>
    );

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    let bd = Infinity;
    data.forEach((d, i) => {
      const dd = Math.abs(g!.sx(d.x) - px);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    setHover(best);
  }

  const h = hover === null ? null : data[hover];
  const xCount = W < 500 ? 3 : 5;
  return (
    <div className="relative" ref={wrapRef}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {g.ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={g.sy(t)} y2={g.sy(t)} stroke="var(--color-line)" strokeDasharray={t === 0 && zeroLine ? "" : "2 4"} />
            <text x={pad.l - 8} y={g.sy(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">
              {compact(t)}
            </text>
          </g>
        ))}
        {g.xt.map((x, i) => (
          <text
            key={i}
            x={g.sx(x)}
            y={H - 6}
            textAnchor={i === 0 ? "start" : i === xCount - 1 ? "end" : "middle"}
            fontSize="11"
            fill="var(--color-muted)"
          >
            {formatX(x)}
          </text>
        ))}
        <path d={g.area} fill={`url(#a${id})`} />
        <path d={g.line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {h && (
          <g>
            <line x1={g.sx(h.x)} x2={g.sx(h.x)} y1={pad.t} y2={H - pad.b} stroke="var(--color-muted)" strokeDasharray="3 3" />
            <circle cx={g.sx(h.x)} cy={g.sy(h.y)} r="5" fill={color} stroke="var(--color-panel)" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-lg border border-line bg-panel-3/95 px-2.5 py-1.5 text-xs shadow-xl"
          style={{ left: `${(g.sx(h.x) / W) * 100}%` }}
        >
          <div className="text-muted">{formatX(h.x)}</div>
          <div className="num font-semibold text-ink">{formatY(h.y)}</div>
        </div>
      )}
    </div>
  );
}

export interface Bar {
  key: string;
  label: string;
  value: number;
  color?: string;
  sub?: string;
}

/** Vertical bars from a zero baseline (positive up, negative down), hatched track behind. */
export function BarChart({
  bars,
  height = 220,
  formatY,
  emptyText = "No data",
  posColor = "var(--color-accent)",
  negColor = "var(--color-down)",
}: {
  bars: Bar[];
  height?: number;
  formatY: (v: number) => string;
  emptyText?: string;
  posColor?: string;
  negColor?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, W] = useWidth();
  const H = W < 500 ? Math.min(height, 190) : height;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  if (bars.length === 0)
    return (
      <div ref={wrapRef} className="grid place-items-center text-sm text-muted" style={{ height: H }}>
        {emptyText}
      </div>
    );

  const vals = bars.map((b) => b.value);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const sy = (y: number) => pad.t + (1 - (y - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const slot = (W - pad.l - pad.r) / bars.length;
  const bw = Math.max(4, Math.min(42, slot * 0.56));
  const labelEvery = Math.ceil(bars.length / Math.max(3, Math.floor(W / 56)));

  return (
    <div className="relative" ref={wrapRef}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" onMouseLeave={() => setHover(null)} role="img">
        <defs>
          <pattern id="hatchp" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="rgb(255 255 255 / .07)" strokeWidth="1" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} stroke="var(--color-line)" strokeDasharray={t === 0 ? "" : "2 4"} />
            <text x={pad.l - 8} y={sy(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">
              {compact(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const cx = pad.l + slot * i + slot / 2;
          const top = sy(Math.max(0, b.value));
          const bot = sy(Math.min(0, b.value));
          const hgt = Math.max(2, bot - top);
          const col = b.color ?? (b.value >= 0 ? posColor : negColor);
          return (
            <g key={b.key} onMouseEnter={() => setHover(i)}>
              <rect x={cx - bw / 2} y={pad.t} width={bw} height={H - pad.t - pad.b} rx="4" fill="url(#hatchp)" />
              <rect x={pad.l + slot * i} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {b.value !== 0 && <rect
                x={cx - bw / 2}
                y={top}
                width={bw}
                height={hgt}
                rx="4"
                fill={col}
                opacity={hover === null || hover === i ? 1 : 0.45}
              />}
              {i % labelEvery === 0 && (
                <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--color-muted)">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-lg border border-line bg-panel-3/95 px-2.5 py-1.5 text-xs shadow-xl"
          style={{ left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%` }}
        >
          <div className="text-muted">{bars[hover].label}</div>
          <div className="num font-semibold text-ink">{formatY(bars[hover].value)}</div>
          {bars[hover].sub && <div className="text-muted">{bars[hover].sub}</div>}
        </div>
      )}
    </div>
  );
}

/** Horizontal bars for a ranked list (e.g. P/L by pair). Labels are text, colour is identity. */
export function HBars({ bars, formatY }: { bars: Bar[]; formatY: (v: number) => string }) {
  const max = Math.max(1e-9, ...bars.map((b) => Math.abs(b.value)));
  if (bars.length === 0) return <div className="py-8 text-center text-sm text-muted">No data</div>;
  return (
    <div className="flex flex-col gap-3">
      {bars.map((b) => (
        <div key={b.key} className="group">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-ink">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} />
              {b.label}
              {b.sub && <span className="text-xs text-muted">{b.sub}</span>}
            </span>
            <span className={`num font-semibold ${b.value >= 0 ? "text-ink" : "text-down"}`}>{formatY(b.value)}</span>
          </div>
          <div className="hatch h-2 overflow-hidden rounded-full bg-panel-2">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${(Math.abs(b.value) / max) * 100}%`,
                background: b.value >= 0 ? b.color : "var(--color-down)",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Two-part donut (e.g. profit vs loss trades) with the headline in the middle. */
export function Donut({
  a,
  b,
  aLabel,
  bLabel,
  center,
  centerSub,
  aColor = "var(--color-accent)",
  bColor = "var(--color-down)",
}: {
  a: number;
  b: number;
  aLabel: string;
  bLabel: string;
  center: string;
  centerSub: string;
  aColor?: string;
  bColor?: string;
}) {
  const [hover, setHover] = useState<"a" | "b" | null>(null);
  const tot = a + b;
  const R = 52;
  const C = 2 * Math.PI * R;
  const fa = tot > 0 ? a / tot : 0;
  const gap = tot > 0 && a > 0 && b > 0 ? 4 : 0;
  return (
    <div className="flex items-center gap-5">
      <div className="relative">
        <svg viewBox="0 0 140 140" width="140" height="140" role="img">
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--color-panel-2)" strokeWidth="14" />
          {tot > 0 && (
            <>
              <circle
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={aColor}
                strokeWidth={hover === "a" ? 16 : 14}
                strokeDasharray={`${Math.max(0, fa * C - gap)} ${C}`}
                transform="rotate(-90 70 70)"
                strokeLinecap="butt"
                onMouseEnter={() => setHover("a")}
                onMouseLeave={() => setHover(null)}
              />
              <circle
                cx="70"
                cy="70"
                r={R}
                fill="none"
                stroke={bColor}
                strokeWidth={hover === "b" ? 16 : 14}
                strokeDasharray={`${Math.max(0, (1 - fa) * C - gap)} ${C}`}
                transform={`rotate(${-90 + fa * 360} 70 70)`}
                onMouseEnter={() => setHover("b")}
                onMouseLeave={() => setHover(null)}
              />
            </>
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="num text-xl font-bold">{hover === "a" ? a : hover === "b" ? b : center}</div>
            <div className="text-[11px] text-muted">{hover === "a" ? aLabel : hover === "b" ? bLabel : centerSub}</div>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: aColor }} />
          {aLabel} <b className="num">{a}</b>
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: bColor }} />
          {bLabel} <b className="num">{b}</b>
        </span>
      </div>
    </div>
  );
}

/** Tiny trend line for cards (no axes). */
export function Sparkline({ data, color = "var(--color-accent)", height = 36 }: { data: number[]; color?: string; height?: number }) {
  const id = useId().replace(/:/g, "");
  if (data.length < 2) return <div style={{ height }} />;
  const W = 120;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const sy = (v: number) => (max === min ? height / 2 : 3 + (1 - (v - min) / (max - min)) * (height - 6));
  const sx = (i: number) => (i / (data.length - 1)) * W;
  const line = data.map((v, i) => `${i ? "L" : "M"}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }}>
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${W},${height}L0,${height}Z`} fill={`url(#s${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
