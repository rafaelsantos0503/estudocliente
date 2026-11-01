"use client"

import {
  startTransition,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react"
import { scannerFiltersSchema, type ScannerFiltersSchema } from "../schemas/scanner.schemas"
import type { ScannerDataSource, ScannerPageState, ScannerContestOption } from "../types/scanner"

const initialFilters = scannerFiltersSchema.parse({})

const toErrorMessage = (error: unknown, fallbackMessage: string) => {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }
  return fallbackMessage
}

export const useScannerPage = ({
  dataSource,
}: {
  dataSource: ScannerDataSource
}) => {
  const [filters, setFilters] = useState<ScannerFiltersSchema>(initialFilters)
  const [contests, setContests] = useState<ScannerContestOption[]>([])
  const [contestsLoading, setContestsLoading] = useState(true)
  const [contestsError, setContestsError] = useState<string | null>(null)
  const [pageState, setPageState] = useState<ScannerPageState>({
    status: "empty",
    selectedContestId: null,
  })

  const contestsRequestIdRef = useRef(0)
  const analysisRequestIdRef = useRef(0)

  const loadContests = useEffectEvent(async () => {
    const requestId = contestsRequestIdRef.current + 1
    contestsRequestIdRef.current = requestId
    setContestsLoading(true)
    setContestsError(null)

    try {
      const nextContests = await dataSource.listContests()
      if (contestsRequestIdRef.current !== requestId) return
      setContests(nextContests)
    } catch (error) {
      if (contestsRequestIdRef.current !== requestId) return
      setContestsError(
        toErrorMessage(error, "Não foi possível carregar os concursos do scanner."),
      )
      setContests([])
    } finally {
      if (contestsRequestIdRef.current === requestId) {
        setContestsLoading(false)
      }
    }
  })

  const loadAnalysis = useEffectEvent(async (contestId: string) => {
    const requestId = analysisRequestIdRef.current + 1
    analysisRequestIdRef.current = requestId

    try {
      const analysis = await dataSource.getAnalysis(contestId)
      if (analysisRequestIdRef.current !== requestId) return
      setPageState({
        status: "loaded",
        selectedContestId: contestId,
        data: analysis,
      })
    } catch (error) {
      if (analysisRequestIdRef.current !== requestId) return
      setPageState({
        status: "error",
        selectedContestId: contestId,
        message: toErrorMessage(error, "Não foi possível montar a leitura do Scanner."),
      })
    }
  })

  useEffect(() => {
    void loadContests()
  }, [])

  useEffect(() => {
    const contestId = filters.contestId
    if (!contestId) {
      analysisRequestIdRef.current += 1
      setPageState({ status: "empty", selectedContestId: null })
      return
    }

    setPageState((current) => {
      if (current.status === "loaded" && current.selectedContestId === contestId) {
        return current
      }

      if (current.status === "loading" && current.selectedContestId === contestId) {
        return current
      }

      return {
        status: "loading",
        selectedContestId: contestId,
      }
    })

    void loadAnalysis(contestId)
  }, [filters.contestId])

  const filteredContests = contests.filter((contest) => {
    const query = filters.search.trim().toLowerCase()
    if (!query) return true

    const haystack = [
      contest.title,
      contest.subtitle,
      contest.careerLabel,
      contest.examBoardLabel,
      String(contest.referenceYear),
    ]
      .join(" ")
      .toLowerCase()

    return haystack.includes(query)
  })

  const setSearch = (search: string) => {
    setFilters((current) => scannerFiltersSchema.parse({ ...current, search }))
  }

  const selectContest = (contestId: string) => {
    setPageState({
      status: "loading",
      selectedContestId: contestId,
    })

    startTransition(() => {
      setFilters((current) => scannerFiltersSchema.parse({ ...current, contestId }))
    })
  }

  const clearContest = () => {
    analysisRequestIdRef.current += 1
    startTransition(() => {
      setFilters((current) => scannerFiltersSchema.parse({ ...current, contestId: null }))
    })
  }

  const retryAnalysis = () => {
    if (!filters.contestId) return
    setPageState({
      status: "loading",
      selectedContestId: filters.contestId,
    })
    void loadAnalysis(filters.contestId)
  }

  const retryContests = () => {
    void loadContests()
  }

  return {
    contests,
    filteredContests,
    contestsLoading,
    contestsError,
    filters,
    pageState,
    setSearch,
    selectContest,
    clearContest,
    retryAnalysis,
    retryContests,
  }
}
