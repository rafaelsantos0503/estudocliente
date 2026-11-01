"use client"

import { Trophy, Clock, FileCheck, Crown, Medal, Award } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ranking/ui/avatar"
import { Badge } from "@/components/ranking/ui/badge"
import { cn } from "@/lib/utils"

interface LeaderboardEntry {
  position: number
  name: string
  initials: string
  time: string
  questions: number
  isYou?: boolean
}

interface PodiumCardProps {
  entry: LeaderboardEntry
  variant: "gold" | "silver" | "bronze"
}

function PodiumCard({ entry, variant }: PodiumCardProps) {
  const config = {
    gold: {
      bg: "bg-gold/10 border-gold/30",
      avatarBg: "bg-gold/20 text-gold",
      icon: Crown,
      iconColor: "text-gold",
      label: "1o lugar",
      size: "h-28",
    },
    silver: {
      bg: "bg-silver/10 border-silver/30",
      avatarBg: "bg-silver/20 text-silver",
      icon: Medal,
      iconColor: "text-silver",
      label: "2o lugar",
      size: "h-24",
    },
    bronze: {
      bg: "bg-bronze/10 border-bronze/30",
      avatarBg: "bg-bronze/20 text-bronze",
      icon: Award,
      iconColor: "text-bronze",
      label: "3o lugar",
      size: "h-20",
    },
  }

  const c = config[variant]
  const Icon = c.icon

  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-xl border p-4 transition-all hover:scale-[1.02]", c.bg)}>
      <div className="relative">
        <Avatar className="size-12">
          <AvatarFallback className={cn("text-sm font-semibold", c.avatarBg)}>
            {entry.initials}
          </AvatarFallback>
        </Avatar>
        <div className={cn("absolute -top-1 -right-1 rounded-full bg-card p-0.5")}>
          <Icon className={cn("size-4", c.iconColor)} />
        </div>
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground text-balance">{entry.name}</p>
        {entry.isYou && (
          <Badge variant="secondary" className="text-xs mt-1 bg-primary/10 text-primary border-0">
            Você
          </Badge>
        )}
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Clock className="size-3" />
          {entry.time}
        </span>
        <span className="flex items-center gap-1">
          <FileCheck className="size-3" />
          {entry.questions}
        </span>
      </div>
    </div>
  )
}

interface LeaderboardTableProps {
  entries: LeaderboardEntry[]
}

export function LeaderboardPodium({ entries }: { entries: LeaderboardEntry[] }) {
  const top3 = entries.slice(0, 3)
  const variants: ("gold" | "silver" | "bronze")[] = ["gold", "silver", "bronze"]

  if (top3.length === 0) return null

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {top3.length >= 2 && (
        <div className="sm:order-1 sm:mt-6">
          <PodiumCard entry={top3[1]} variant="silver" />
        </div>
      )}
      <div className="sm:order-0">
        <PodiumCard entry={top3[0]} variant="gold" />
      </div>
      {top3.length >= 3 && (
        <div className="sm:order-2 sm:mt-10">
          <PodiumCard entry={top3[2]} variant="bronze" />
        </div>
      )}
    </div>
  )
}

export function LeaderboardTable({ entries }: LeaderboardTableProps) {
  const remaining = entries.slice(3)

  if (remaining.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {remaining.map((entry) => (
        <div
          key={entry.position}
          className={cn(
            "flex items-center gap-4 rounded-lg p-3 transition-colors",
            entry.isYou
              ? "bg-primary/5 border border-primary/20"
              : "hover:bg-muted/50"
          )}
        >
          <span className="w-8 text-center text-sm font-bold text-muted-foreground">
            {entry.position}
          </span>
          <Avatar className="size-9">
            <AvatarFallback className="text-xs font-medium bg-secondary text-secondary-foreground">
              {entry.initials}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-foreground truncate">{entry.name}</p>
              {entry.isYou && (
                <Badge variant="secondary" className="text-xs bg-primary/10 text-primary border-0">
                  Você
                </Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5" />
              {entry.time}
            </span>
            <span className="flex items-center gap-1.5 min-w-[3rem] justify-end">
              <FileCheck className="size-3.5" />
              {entry.questions}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}
