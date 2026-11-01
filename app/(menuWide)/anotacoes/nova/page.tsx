"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"

export default function NovaAnotacaoPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace("/anotacoes?compose=1")
  }, [router])

  return (
    <main className="w-full px-6 py-8">
      <Card>
        <CardContent className="p-6 text-small text-muted">
          Redirecionando para o criador rápido de anotações...
        </CardContent>
      </Card>
    </main>
  )
}
