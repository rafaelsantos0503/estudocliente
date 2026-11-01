import { CatalogCrudPage } from "@/components/admin/CatalogCrudPage"

export default function AdminProfissoesPage() {
  return (
    <CatalogCrudPage
      title="Cadastro de profissoes (SUPERADM)"
      description="Gerencie profissoes usadas nos filtros e importacoes."
      endpoint="/admin/careers"
      entityLabel="profissao"
      entityPlural="profissoes"
      deleteWarning={{
        title: "Excluir profissao em cascata?",
        message: "Esta acao remove a profissao e limpa dados relacionados de forma permanente.",
        risks: [
          "Concursos vinculados a esta profissao serao removidos.",
          "Simulados, sessoes e tags ligadas a esta profissao serao apagados.",
          "Preferencias e vinculos de usuarios com esta profissao serao limpos.",
          "Esta acao nao pode ser desfeita.",
        ],
        confirmLabel: "Confirmar exclusao em cascata",
        cancelLabel: "Manter profissao",
      }}
      enableImageUpload
      imageFolder="careers"
    />
  )
}
