import type { CSSProperties } from "react"

type Bar = {
  height: string
  isMuted?: boolean
}

const bars: Bar[] = [
  { height: "42%" },
  { height: "58%" },
  { height: "32%", isMuted: true },
  { height: "68%" },
  { height: "50%" },
  { height: "38%", isMuted: true },
]

export function ChartPanel() {
  return (
    <div className="chart-panel">
      <div className="chart-legend">
        <span>
          <i className="legend-dot is-primary"></i> Acertos
        </span>
        <span>
          <i className="legend-dot is-muted"></i> Erros
        </span>
      </div>
      <div className="chart-lines">
        <svg viewBox="0 0 240 90" aria-hidden="true" focusable="false">
          <path className="chart-line chart-line-primary" d="M 8 68 L 48 42 L 88 52 L 128 30 L 168 38 L 208 18" />
          <path className="chart-line chart-line-muted" d="M 8 58 L 48 64 L 88 60 L 128 56 L 168 62 L 208 70" />
          <circle className="chart-point" cx="208" cy="18" r="3" />
        </svg>
      </div>
      <div className="chart-bars">
        {bars.map((bar, index) => (
          <span
            key={`${bar.height}-${index}`}
            className={`bar${bar.isMuted ? " is-muted" : ""}`}
            style={{ "--h": bar.height } as CSSProperties}
          ></span>
        ))}
      </div>
    </div>
  )
}
