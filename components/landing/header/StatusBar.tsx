import { StatusActionButton } from "./StatusActionButton"
import { StatusPill } from "./StatusPill"

export function StatusBar() {
  return (
    <div className="status-bar">
      <div className="container status-container">
        <div className="user-status">
          <StatusPill className="points-display" iconClass="fas fa-star" text="Plataforma completa" />
          <StatusPill className="rank-badge" iconClass="fas fa-signal" text="Radar de concursos ativo" />
          <StatusPill className="level-display" iconClass="fas fa-rocket" text="Simulados inteligentes" />
        </div>
        <div className="status-actions">
          <StatusActionButton
            className="btn-review"
            href="/concursos"
            iconClass="fas fa-bell"
            label="Alertas"
          />
          <StatusActionButton
            className="btn-simulated"
            href="/questoes"
            iconClass="fas fa-circle-question"
            label="Banco de questões"
          />
        </div>
      </div>
    </div>
  )
}
