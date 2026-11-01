"use client"

import { useEffect } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"

export default function EditarAnotacaoPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const noteId = typeof params?.id === "string" ? params.id : ""

  useEffect(() => {
    if (!noteId) {
      router.replace("/anotacoes")
      return
    }
    router.replace(`/anotacoes?edit=${encodeURIComponent(noteId)}`)
  }, [noteId, router])

  return (
    <main className="w-full px-6 py-8">
      <Card>
        <CardContent className="p-6 text-small text-muted">
          Redirecionando para o editor rápido...
        </CardContent>
      </Card>
    </main>
  )
}
