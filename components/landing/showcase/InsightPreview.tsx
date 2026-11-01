export function InsightPreview() {
  return (
    <div className="insight-preview">
      <div className="insight-header">
        <div className="insight-score">
          <strong>Foco recomendado</strong>
          <span>Priorizar Direito Constitucional</span>
        </div>
        <span className="insight-chip">Nível intermediário</span>
      </div>
      <div className="insight-tags">
        <span className="chip is-strong">Controle de constitucionalidade</span>
        <span className="chip">Poderes</span>
        <span className="chip">Direitos sociais</span>
        <span className="chip is-muted">Jurisprudência</span>
      </div>
      <div className="insight-list">
        <div className="insight-item">
          <span>Questões priorizadas</span>
          <strong>128</strong>
        </div>
        <div className="insight-item">
          <span>Tópicos pendentes</span>
          <strong>9</strong>
        </div>
        <div className="insight-item">
          <span>Erros recorrentes</span>
          <strong>3</strong>
        </div>
      </div>
    </div>
  )
}
