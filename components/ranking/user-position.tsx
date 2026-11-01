"use client"

import { TrendingUp, Hash, Clock, FileCheck, Users, ChevronUp, ChevronDown, Minus } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ranking/ui/avatar"
import { Badge } from "@/components/ranking/ui/badge"
import { cn } from "@/lib/utils"

interface PositionCardProps {
  label: string
  contestName?: string
  position: number
  total: number
  time?: string
  questions?: number
  trend?: "up" | "down" | "stable"
}

function PositionCard({ label, contestName, position, total, time, questions, trend }: PositionCardProps) {
  const percentage = total > 0 ? ((total - position + 1) / total) * 100 : 0

  return (
    <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-3 transition-all hover:shadow-md">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
          {contestName && (
            <p className="text-sm font-medium text-foreground mt-0.5 text-pretty">{contestName}</p>
          )}
        </div>
        {trend && (
          <div className={cn(
            "flex items-center gap-0.5 text-xs font-medium rounded-full px-2 py-0.5",
            trend === "up" && "bg-emerald-100 text-emerald-700",
            trend === "down" && "bg-rose-100 text-rose-700",
            trend === "stable" && "bg-slate-100 text-slate-500"
          )}>
            {trend === "up" && <ChevronUp className="size-3" />}
            {trend === "down" && <ChevronDown className="size-3" />}
            {trend === "stable" && <Minus className="size-3" />}
            {trend === "up" ? "Subindo" : trend === "down" ? "Descendo" : "Estável"}
          </div>
        )}
      </div>

      <div className="flex items-end justify-between">
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-bold font-mono text-primary">#{position}</span>
          <span className="text-sm text-muted-foreground">/ {total}</span>
        </div>
      </div>

      <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {(time || questions !== undefined) && (
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
          {time && (
            <span className="flex items-center gap-1.5">
              <Clock className="size-3" />
              Tempo: {time}
            </span>
          )}
          {questions !== undefined && (
            <span className="flex items-center gap-1.5">
              <FileCheck className="size-3" />
              Questões: {questions}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

interface NearbyCompetitor {
  name: string
  initials: string
  position: number
  time: string
  isYou?: boolean
}

interface UserPositionPanelProps {
  contestName: string
  contestPosition: number
  contestTotal: number
  contestTime: string
  contestQuestions: number
  globalPosition: number
  globalTotal: number
  globalTime: string
  nearbyCompetitors: NearbyCompetitor[]
}

export function UserPositionPanel({
  contestName,
  contestPosition,
  contestTotal,
  contestTime,
  contestQuestions,
  globalPosition,
  globalTotal,
  globalTime,
  nearbyCompetitors,
}: UserPositionPanelProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <TrendingUp className="size-5 text-primary" />
        <div>
          <h2 className="text-base font-semibold text-foreground">Sua posição</h2>
          <p className="text-xs text-muted-foreground">Ranking no concurso e geral da plataforma</p>
        </div>
      </div>

      <PositionCard
        label="Concurso"
        contestName={contestName}
        position={contestPosition}
        total={contestTotal}
        time={contestTime}
        questions={contestQuestions}
        trend="up"
      />

      <PositionCard
        label="Global"
        position={globalPosition}
        total={globalTotal}
        time={globalTime}
        trend="stable"
      />

      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Users className="size-4 text-muted-foreground" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Perto de você
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {nearbyCompetitors.map((competitor, idx) => (
            <div
              key={idx}
              className={cn(
                "flex items-center gap-3 rounded-lg p-2.5 transition-colors",
                competitor.isYou
                  ? "bg-primary/5 border border-primary/20"
                  : "hover:bg-muted/50"
              )}
            >
              <span className="w-6 text-center text-xs font-bold text-muted-foreground">
                #{competitor.position}
              </span>
              <Avatar className="size-7">
                <AvatarFallback className={cn(
                  "text-xs font-medium",
                  competitor.isYou ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"
                )}>
                  {competitor.initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium text-foreground truncate">{competitor.name}</p>
                  {competitor.isYou && (
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-primary/10 text-primary border-0">
                      Você
                    </Badge>
                  )}
                </div>
              </div>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="size-3" />
                {competitor.time}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
