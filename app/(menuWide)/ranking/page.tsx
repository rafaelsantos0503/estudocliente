"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Trophy, Users } from "lucide-react"
import { apiFetch, ApiError } from "@/lib/http"
import { SearchHeader } from "@/components/ranking/search-header"
import { LeaderboardPodium, LeaderboardTable } from "@/components/ranking/leaderboard"
import { UserPositionPanel } from "@/components/ranking/user-position"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ranking/ui/tabs"
import { getNameInitials } from "@/components/ranking/utils"

type RankingContest = {
  id: string
  title: string
}

type RankingRow = {
  user_id: string
  name: string
  total_minutes: number
  total_questions: number
  position: number
}

type RankingResponse = {
  contest: RankingContest | null
  leaderboard: RankingRow[]
  me: RankingRow | null
  around: RankingRow[]
  total_users: number
  global: {
    me: RankingRow | null
    around: RankingRow[]
    total_users: number
  }
}

type ContestSearchItem = {
  id: string
  title: string
}

type ContestListResponse = {
  data: ContestSearchItem[]
}

type StudyPlanSummary = {
  contest_id?: string | null
}

type StudyPlanListResponse = {
  data?: StudyPlanSummary[]
}

type ContestSummary = {
  id: string
  nome?: string | null
  title?: string | null
}

type ContestSummaryListResponse = {
  data?: ContestSummary[]
}

const formatMinutes = (minutes: number) => {
  const clamped = Math.max(0, Math.floor(minutes))
  const hours = Math.floor(clamped / 60)
  const rest = clamped % 60
  if (hours <= 0) return `${rest}min`
  if (rest === 0) return `${hours}h`
  return `${hours}h ${rest}min`
}

const getErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message || fallback
  if (error instanceof Error) return error.message || fallback
  return fallback
}

export default function RankingPage() {
  const [ranking, setRanking] = useState<RankingResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [searchBusy, setSearchBusy] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [searchResults, setSearchResults] = useState<ContestSearchItem[]>([])
  const [plannedContests, setPlannedContests] = useState<ContestSearchItem[]>([])
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null)

  const loadRanking = useCallback(async (contestId?: string) => {
    setBusy(true)
    setError(null)
    try {
      const query = contestId ? `?contest_id=${encodeURIComponent(contestId)}` : ""
      const response = await apiFetch<RankingResponse>(`/ranking${query}`, { cache: "no-store" })
      setRanking(response)
    } catch (err) {
      setRanking(null)
      setError(getErrorMessage(err, "Nao foi possivel carregar o ranking."))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void loadRanking()
  }, [loadRanking])

  useEffect(() => {
    let cancelled = false

    const loadPlannedContests = async () => {
      try {
        const studyPlansResponse = await apiFetch<StudyPlanListResponse>("/cronograma/study-plans", {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return

        const contestIds = Array.from(
          new Set(
            (studyPlansResponse.data ?? [])
              .map((studyPlan) => studyPlan.contest_id?.trim())
              .filter((contestId): contestId is string => Boolean(contestId)),
          ),
        )

        if (!contestIds.length) {
          setPlannedContests([])
          return
        }

        const params = new URLSearchParams()
        params.set("view", "summary")
        params.set("page_size", String(contestIds.length))
        params.set("page", "1")
        params.set("ids", contestIds.join(","))

        const contestsResponse = await apiFetch<ContestSummaryListResponse>(`/contests?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        })
        if (cancelled) return

        const contestTitleById = new Map<string, string>()
        for (const contest of contestsResponse.data ?? []) {
          const title = (contest.title ?? contest.nome ?? "").trim()
          if (!title) continue
          contestTitleById.set(contest.id, title)
        }

        const options = contestIds
          .map((contestId) => ({
            id: contestId,
            title: contestTitleById.get(contestId) ?? "Concurso",
          }))
          .sort((left, right) => left.title.localeCompare(right.title, "pt-BR"))

        setPlannedContests(options)
      } catch {
        if (cancelled) return
        setPlannedContests([])
      }
    }

    void loadPlannedContests()

    return () => {
      cancelled = true
    }
  }, [])

  const searchContests = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim()
    if (!q) {
      setSearchResults([])
      setSearchError(null)
      setSearchBusy(false)
      return
    }

    setSearchBusy(true)
    setSearchError(null)

    try {
      const params = new URLSearchParams()
      params.set("q", q)
      params.set("page_size", "10")
      params.set("page", "1")

      const response = await apiFetch<ContestListResponse>(`/contests?${params.toString()}`, {
        cache: "no-store",
      })

      setSearchResults(Array.isArray(response.data) ? response.data : [])
    } catch (err) {
      setSearchResults([])
      setSearchError(getErrorMessage(err, "Nao foi possivel buscar concursos."))
    } finally {
      setSearchBusy(false)
    }
  }, [])

  useEffect(() => {
    const debounceTimer = window.setTimeout(() => {
      void searchContests(searchQuery)
    }, 350)

    return () => window.clearTimeout(debounceTimer)
  }, [searchQuery, searchContests])

  const handleSelectContest = async (contest: ContestSearchItem) => {
    setSearchResults([])
    setSearchQuery(contest.title)
    setSelectedContestId(contest.id)
    await loadRanking(contest.id)
  }

  const contestTitle = ranking?.contest?.title ?? "Sem concurso vinculado"
  const hasContest = Boolean(ranking?.contest?.id)

  const contestLeaderboardEntries = useMemo(() => {
    const meId = ranking?.me?.user_id
    return [...(ranking?.leaderboard ?? [])]
      .sort((left, right) => left.position - right.position)
      .map((entry) => ({
        position: entry.position,
        name: entry.name,
        initials: getNameInitials(entry.name),
        time: formatMinutes(entry.total_minutes),
        questions: entry.total_questions ?? 0,
        isYou: Boolean(meId && meId === entry.user_id),
      }))
  }, [ranking])

  const leaderboardEntries = contestLeaderboardEntries

  const nearbyCompetitors = useMemo(() => {
    const meId = ranking?.me?.user_id
    const source = ranking?.around ?? []

    return source.map((entry) => ({
      name: meId && meId === entry.user_id ? "Voce" : entry.name,
      initials: getNameInitials(entry.name),
      position: entry.position,
      time: formatMinutes(entry.total_minutes),
      isYou: Boolean(meId && meId === entry.user_id),
    }))
  }, [ranking])

  const hasLeaderboard = leaderboardEntries.length > 0

  const canRenderPositionPanel = Boolean(
    ranking?.me?.position && ranking?.total_users,
  )

  const rankingContent = busy ? (
    <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">Carregando ranking...</div>
  ) : error ? (
    <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{error}</div>
  ) : !hasContest ? (
    <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
      Sem concurso vinculado ao seu cronograma.
    </div>
  ) : !hasLeaderboard ? (
    <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
      Sem dados de ranking para este concurso ainda.
    </div>
  ) : (
    <>
      <LeaderboardPodium entries={leaderboardEntries} />
      <div className="mt-5">
        <LeaderboardTable entries={leaderboardEntries} />
      </div>
    </>
  )

  const positionContent = canRenderPositionPanel ? (
    <UserPositionPanel
      contestName={contestTitle}
      contestPosition={ranking?.me?.position ?? 1}
      contestTotal={ranking?.total_users ?? 1}
      contestTime={ranking?.me ? formatMinutes(ranking.me.total_minutes) : "0min"}
      contestQuestions={ranking?.me?.total_questions ?? 0}
      globalPosition={ranking?.me?.position ?? 1}
      globalTotal={ranking?.total_users ?? 1}
      globalTime={ranking?.me ? formatMinutes(ranking.me.total_minutes) : "0min"}
      nearbyCompetitors={nearbyCompetitors}
    />
  ) : (
    <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
      Sem registros suficientes para calcular sua posicao no ranking.
    </div>
  )

  return (
    <main className="min-h-screen bg-background">
      <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5 lg:p-6">
          <div className="mb-6">
            <SearchHeader
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              plannedContests={plannedContests}
              selectedContestId={selectedContestId}
              onContestSelect={(contestId) => {
                setSelectedContestId(contestId)
                void loadRanking(contestId ?? undefined)
              }}
              disabled={busy}
            />

            {searchError ? <p className="mt-3 text-sm text-red-600">{searchError}</p> : null}
            {searchBusy ? <p className="mt-3 text-sm text-muted-foreground">Buscando concursos...</p> : null}

            {searchResults.length ? (
              <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
                <div className="divide-y divide-border">
                  {searchResults.map((contest) => (
                    <button
                      key={contest.id}
                      type="button"
                      onClick={() => void handleSelectContest(contest)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-muted/50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-foreground">{contest.title}</div>
                      </div>
                      <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Ver ranking</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="lg:hidden">
            <Tabs defaultValue="ranking" className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="ranking" className="flex-1 gap-1.5">
                  <Trophy className="size-4" />
                  Top 10
                </TabsTrigger>
                <TabsTrigger value="position" className="flex-1 gap-1.5">
                  <Users className="size-4" />
                  Sua posicao
                </TabsTrigger>
              </TabsList>
              <TabsContent value="ranking" className="mt-4">
                <div className="flex flex-col gap-6">{rankingContent}</div>
              </TabsContent>
              <TabsContent value="position" className="mt-4">
                {positionContent}
              </TabsContent>
            </Tabs>
          </div>

          <div className="hidden lg:grid lg:grid-cols-3 lg:gap-6">
            <div className="col-span-2 flex flex-col gap-6">
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Trophy className="size-5 text-primary" />
                    <h2 className="text-base font-semibold text-foreground">Top 10</h2>
                  </div>
                  <span className="text-xs text-muted-foreground">{contestTitle}</span>
                </div>

                {rankingContent}
              </div>
            </div>

            <div className="col-span-1">{positionContent}</div>
          </div>
        </div>
      </div>
    </main>
  )
}
