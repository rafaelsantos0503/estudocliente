import { CatalogCrudPage } from "@/components/admin/CatalogCrudPage"

export default function AdminMateriasPage() {
  return (
    <CatalogCrudPage
      title="Cadastro de materias (SUPERADM)"
      description="Gerencie materias usadas nos filtros e importacoes."
      endpoint="/admin/subjects"
      entityLabel="materia"
      entityPlural="materias"
      enableJsonImport
    />
  )
}
