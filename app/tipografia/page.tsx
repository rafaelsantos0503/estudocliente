import Link from "next/link"

export default function TipografiaPage() {
  return (
    <main className="min-h-screen bg-[color:var(--ds-bg)] px-6 py-10 text-text md:px-10">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10">
        <header className="rounded-2xl border border-border bg-surface p-6 md:p-8">
          <p className="text-caption uppercase tracking-[0.08em] text-muted">Sistema Tipografico</p>
          <h1 className="text-display mt-3">Inter global para leitura limpa e moderna</h1>
          <p className="text-body-lg reading-measure mt-4 text-muted">
            Esta pagina demonstra todos os niveis semanticos de tipografia com foco em conforto de leitura
            para rotina de estudo, sem alterar a paleta de cores existente.
          </p>
        </header>

        <section className="rounded-2xl border border-border bg-surface p-6 md:p-8">
          <h2 className="text-h2">Escala Tipografica</h2>
          <div className="mt-6 space-y-5">
            <p className="text-display">display - IA para sua aprovacao com clareza</p>
            <p className="text-h1">h1 - Planejamento inteligente para concursos</p>
            <p className="text-h2">h2 - Entenda seu progresso em profundidade</p>
            <p className="text-h3">h3 - Ciclos de estudo com consistencia</p>
            <p className="text-h4">h4 - Metas realistas para manter o ritmo</p>
            <p className="text-title">title - Bloco de contexto e tomada de decisao</p>
            <p className="text-body-lg reading-measure">
              body-lg - Texto introdutorio para orientar o aluno antes da execucao.
            </p>
            <p className="text-body reading-measure">
              body - Texto corrido principal para explicacoes detalhadas, instrucoes e feedbacks do sistema.
            </p>
            <p className="text-body-sm reading-measure text-muted">
              body-sm - Texto auxiliar para informacoes secundarias sem perder legibilidade.
            </p>
            <p className="text-caption uppercase tracking-[0.06em] text-muted">
              caption - atualizado ha 2 minutos
            </p>
            <p className="text-ui">label/ui - filtros, tabs, botoes e campos de formulario</p>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-6 md:p-8">
          <h2 className="text-h2">Elementos de Conteudo</h2>
          <p className="text-body reading-measure mt-5">
            Paragrafos longos devem manter uma largura de leitura entre 65ch e 72ch para reduzir fadiga visual.
            Este bloco usa a classe <code className="rounded bg-[color:var(--ds-surface-2)] px-1.5 py-0.5">reading-measure</code>.
          </p>

          <ul className="text-body reading-measure mt-4 list-disc space-y-2 pl-6">
            <li>Listas seguem a mesma base tipografica de body.</li>
            <li>Hierarquia vem de escala, espaco e line-height, nao de peso excessivo.</li>
            <li>Leitura continua fluida em light e dark mode.</li>
          </ul>

          <blockquote className="text-body-lg reading-measure mt-6 border-l-4 border-brand-blue pl-4 text-muted">
            "Quando a tipografia e silenciosa, o foco volta para o estudo."
          </blockquote>

          <p className="text-body reading-measure mt-6">
            Link no mesmo sistema:{" "}
            <Link className="font-medium text-brand-blue underline underline-offset-2" href="/concursos">
              ver concursos disponiveis
            </Link>
            .
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-6 md:p-8">
          <h2 className="text-h2">UI: Botao e Input</h2>
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              type="button"
              className="text-ui inline-flex h-11 items-center justify-center rounded-xl bg-brand-blue px-5 text-white transition hover:bg-[color:var(--brand-blue-violet)]"
            >
              Iniciar sessao de estudo
            </button>

            <label className="text-ui flex w-full max-w-md flex-col gap-2">
              Buscar materia
              <input
                className="text-ui h-11 rounded-xl border border-border bg-[color:var(--ds-surface)] px-3 outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/25"
                placeholder="Ex.: Direito Constitucional"
                type="text"
              />
            </label>
          </div>
        </section>
      </div>
    </main>
  )
}
