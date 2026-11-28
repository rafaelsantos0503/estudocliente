"use client"

import { redirect } from "next/navigation"
import PlanosPage from "@/components/account/PlanosPage"
import { PAYMENTS_ENABLED } from "@/lib/features"

export default function PlanosPageRoute() {
  if (!PAYMENTS_ENABLED) redirect("/")
  return <PlanosPage />
}
