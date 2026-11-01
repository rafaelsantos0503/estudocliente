import type { CSSProperties } from "react"

type ReportCard = {
  title: string
  delta: string
  width: string
}

const reportCards: ReportCard[] = [
  { title: "Direito Adm", delta: "+24 pontos", width: "70%" },
  { title: "Português", delta: "+12 pontos", width: "52%" },
  { title: "Constitucional", delta: "+18 pontos", width: "64%" },
  { title: "RLM", delta: "+9 pontos", width: "40%" },
]

export function ReportPreview() {
  return (
    <div className="report-preview">
      <div className="report-summary">
        <div className="report-donut" style={{ "--value": 72 } as CSSProperties}>
          <span>72%</span>
        </div>
        <div className="report-details">
          <h4>Performance mensal</h4>
          <p>Comparativo com as últimas 4 semanas.</p>
          <div className="report-stats">
            <div className="report-stat">
              <strong>+18%</strong>
              <span>Acertos</span>
            </div>
            <div className="report-stat">
              <strong>+12</strong>
              <span>Simulados</span>
            </div>
            <div className="report-stat">
              <strong>7h</strong>
              <span>Revisão</span>
            </div>
          </div>
        </div>
      </div>
      <div className="report-cards">
        {reportCards.map((card) => (
          <div key={card.title} className="report-card">
            <strong>{card.title}</strong>
            <span>{card.delta}</span>
            <div className="report-mini-bar" style={{ "--w": card.width } as CSSProperties}></div>
          </div>
        ))}
      </div>
    </div>
  )
}
