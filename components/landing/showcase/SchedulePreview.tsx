export function SchedulePreview() {
  return (
    <div className="schedule-preview">
      <div className="schedule-header">
        <span className="schedule-title">Semana 03</span>
        <span className="schedule-pill">Auto-ajuste</span>
      </div>
      <div className="schedule-days">
        <div className="schedule-day is-active">
          <span>SEG</span>
          <strong>Direito Adm</strong>
        </div>
        <div className="schedule-day">
          <span>TER</span>
          <strong>Português</strong>
        </div>
        <div className="schedule-day">
          <span>QUA</span>
          <strong>RLM</strong>
        </div>
        <div className="schedule-day is-active">
          <span>QUI</span>
          <strong>Constitucional</strong>
        </div>
      </div>
      <div className="schedule-tasks">
        <div className="schedule-item">
          <strong>19:00</strong>
          <span>Revisão focada + questões</span>
          <span className="schedule-badge">45 questões</span>
        </div>
        <div className="schedule-item">
          <strong>20:30</strong>
          <span>Simulado rápido</span>
          <span className="schedule-badge">30 min</span>
        </div>
      </div>
    </div>
  )
}
