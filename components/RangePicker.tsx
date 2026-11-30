"use client";
import { RANGES, keyLabel, type RangeState } from "@/lib/useHistory";

export default function RangePicker({ r, loading }: { r: RangeState; loading?: boolean }) {
  return (
    <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
      {/* phone: big pills like the reference */}
      <div className="-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:hidden">
        {RANGES.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => r.setRange(x.id)}
            className={`shrink-0 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
              r.range === x.id ? "bg-accent text-accent-ink" : "bg-panel-2 text-ink"
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="hidden rounded-xl border border-line bg-panel p-1 lg:flex">
        {RANGES.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => r.setRange(x.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              r.range === x.id ? "bg-panel-3 text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>
      {r.range === "custom" ? (
        <div className="flex items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs text-muted">
          <CalIcon />
          <input
            type="date"
            value={r.cFrom}
            max={r.today}
            onChange={(e) => e.target.value && r.setCFrom(e.target.value)}
            className="bg-transparent text-ink outline-none [color-scheme:dark]"
          />
          <span>—</span>
          <input
            type="date"
            value={r.cTo}
            max={r.today}
            onChange={(e) => e.target.value && r.setCTo(e.target.value)}
            className="bg-transparent text-ink outline-none [color-scheme:dark]"
          />
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-xs text-ink">
          <CalIcon />
          {r.multiDay ? `${keyLabel(r.fromK)} — ${keyLabel(r.toK)}` : keyLabel(r.fromK)}
        </div>
      )}
      {loading && <span className="text-xs text-muted">loading…</span>}
    </div>
  );
}

function CalIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}
