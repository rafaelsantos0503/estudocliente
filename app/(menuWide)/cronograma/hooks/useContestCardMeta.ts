"use client"

import { useEffect, useRef, useState } from "react"
import { fetchContestDetail, searchContestDetails } from "../../../api/cronograma/client"
import { resolveImageUrl } from "@/lib/images"
import { toNullableNumber } from "../utils/cronograma-formatters"
import {
  buildContestCardMetaFromContestOption,
  buildContestCardMetaFromStudyPlan,
  normalizeContestLookup,
  resolveContestBoardName,
} from "../utils/cronograma-contest"
import type { ContestCardMeta, ContestOption } from "../types/ui"
import type { StudyPlan } from "../types/domain"
import type { ContestDetailResponse } from "../../../api/cronograma/contracts"

function mergeContestMeta(
  current: ContestCardMeta | undefined,
  incoming: ContestCardMeta,
): ContestCardMeta {
  return {
    id: incoming.id,
    name: incoming.name || current?.name || null,
    imageUrl: incoming.imageUrl || current?.imageUrl || null,
    examDate: incoming.examDate ?? current?.examDate ?? null,
    boardName: incoming.boardName || current?.boardName || null,
    careerId: incoming.careerId ?? current?.careerId ?? null,
    careerName: incoming.careerName || current?.careerName || null,
    organization: incoming.organization || current?.organization || null,
    education: incoming.education || current?.education || null,
    area: incoming.area || current?.area || null,
    status: incoming.status || current?.status || null,
    statusLabel: incoming.statusLabel || current?.statusLabel || null,
    vacancies: incoming.vacancies ?? current?.vacancies ?? null,
    salaryMin: incoming.salaryMin ?? current?.salaryMin ?? null,
    salaryMax: incoming.salaryMax ?? current?.salaryMax ?? null,
    registrationEnd: incoming.registrationEnd ?? current?.registrationEnd ?? null,
    examTime: incoming.examTime ?? current?.examTime ?? null,
    examLocationCity: incoming.examLocationCity || current?.examLocationCity || null,
    examLocationState: incoming.examLocationState || current?.examLocationState || null,
    stepsCount: incoming.stepsCount ?? current?.stepsCount ?? null,
    subjectCount: incoming.subjectCount ?? current?.subjectCount ?? null,
    questionsCount: incoming.questionsCount ?? current?.questionsCount ?? null,
    editalUrl: incoming.editalUrl || current?.editalUrl || null,
    rectificationUrl: incoming.rectificationUrl || current?.rectificationUrl || null,
    finalResultUrl: incoming.finalResultUrl || current?.finalResultUrl || null,
  }
}

function hasMetaChanged(a: ContestCardMeta, b: ContestCardMeta): boolean {
  return (
    a.name !== b.name ||
    a.imageUrl !== b.imageUrl ||
    a.examDate !== b.examDate ||
    a.boardName !== b.boardName ||
    a.careerId !== b.careerId ||
    a.careerName !== b.careerName ||
    a.organization !== b.organization ||
    a.education !== b.education ||
    a.area !== b.area ||
    a.status !== b.status ||
    a.statusLabel !== b.statusLabel ||
    a.vacancies !== b.vacancies ||
    a.salaryMin !== b.salaryMin ||
    a.salaryMax !== b.salaryMax ||
    a.registrationEnd !== b.registrationEnd ||
    a.examTime !== b.examTime ||
    a.examLocationCity !== b.examLocationCity ||
    a.examLocationState !== b.examLocationState ||
    a.stepsCount !== b.stepsCount ||
    a.subjectCount !== b.subjectCount ||
    a.questionsCount !== b.questionsCount ||
    a.editalUrl !== b.editalUrl ||
    a.rectificationUrl !== b.rectificationUrl ||
    a.finalResultUrl !== b.finalResultUrl
  )
}

const hasRichContestMeta = (meta: ContestCardMeta | undefined) => {
  if (!meta) return false
  const hasCounters = meta.subjectCount != null || meta.questionsCount != null
  return Boolean(
    hasCounters &&
      (meta.boardName ||
        meta.organization ||
        meta.education ||
        meta.area ||
        meta.status ||
        meta.statusLabel ||
        meta.vacancies != null ||
        meta.salaryMin != null ||
        meta.salaryMax != null ||
        meta.registrationEnd ||
        meta.examTime ||
        meta.examLocationCity ||
        meta.examLocationState ||
        meta.stepsCount != null ||
        meta.editalUrl ||
        meta.rectificationUrl ||
        meta.finalResultUrl),
  )
}

const extractContestDetailList = (response: unknown): ContestDetailResponse[] => {
  if (!response || typeof response !== "object") return []

  const record = response as Record<string, unknown>
  const directData = record.data
  if (Array.isArray(directData)) {
    return directData.filter(
      (entry): entry is ContestDetailResponse => Boolean(entry && typeof entry === "object"),
    )
  }

  if (directData && typeof directData === "object") {
    const nested = directData as Record<string, unknown>
    if (Array.isArray(nested.data)) {
      return nested.data.filter(
        (entry): entry is ContestDetailResponse => Boolean(entry && typeof entry === "object"),
      )
    }
    return [directData as ContestDetailResponse]
  }

  if (record.contest && typeof record.contest === "object") {
    return [record.contest as ContestDetailResponse]
  }

  if (record.item && typeof record.item === "object") {
    return [record.item as ContestDetailResponse]
  }

  return [response as ContestDetailResponse]
}

const buildContestCardMetaFromDetail = (
  payload: ContestDetailResponse,
  fallbackContestId?: string,
): ContestCardMeta | null => {
  const contestId = payload.id?.trim() || fallbackContestId?.trim() || ""
  if (!contestId) return null

  const subjectCount =
    typeof payload.subject_count === "number" && Number.isFinite(payload.subject_count)
      ? payload.subject_count
      : null
  const questionsCount =
    typeof payload.questions_count === "number" && Number.isFinite(payload.questions_count)
      ? payload.questions_count
      : null

  return {
    id: contestId,
    name: payload.title?.trim() || payload.nome?.trim() || null,
    imageUrl: resolveImageUrl(payload.image_url ?? payload.imageUrl) || null,
    examDate: payload.exam_date ?? payload.examDate ?? null,
    boardName: resolveContestBoardName(payload),
    careerId: payload.career?.id?.trim() || payload.career_id?.trim() || null,
    careerName: payload.career?.name?.trim() || payload.career_name?.trim() || null,
    organization: payload.scope?.trim() || null,
    education: payload.level?.trim() || payload.education?.trim() || null,
    area: payload.area?.trim() || null,
    status: payload.status?.trim() || null,
    statusLabel: payload.status_label?.trim() || payload.statusLabel?.trim() || null,
    vacancies:
      typeof payload.vacancies === "number"
        ? payload.vacancies
        : toNullableNumber(payload.vacancies),
    salaryMin: toNullableNumber(payload.salary_min),
    salaryMax: toNullableNumber(payload.salary_max),
    registrationEnd: payload.registration_end ?? payload.registrationEnd ?? null,
    examTime: payload.exam_time ?? payload.examTime ?? null,
    examLocationCity:
      payload.exam_location_city?.trim() || payload.examLocationCity?.trim() || null,
    examLocationState:
      payload.exam_location_state?.trim() || payload.examLocationState?.trim() || null,
    stepsCount:
      typeof payload.steps_count === "number" && Number.isFinite(payload.steps_count)
        ? payload.steps_count
        : Array.isArray(payload.steps)
          ? payload.steps.length
          : null,
    subjectCount,
    questionsCount,
    editalUrl: payload.edital_url?.trim() || null,
    rectificationUrl: payload.rectification_url?.trim() || null,
    finalResultUrl: payload.final_result_url?.trim() || null,
  }
}

interface UseContestCardMetaParams {
  contests: ContestOption[]
  studyPlans: StudyPlan[]
  contestCardContestId: string | null
  activeStudyPlanContestId: string | null
  planContestId: string | null
  wizardSelectedContestId: string | null
  contestCardLookupNames: string[]
  contestCardHasLookupContext: boolean
}

const chunkArray = <T,>(items: T[], size: number): T[][] => {
  if (size <= 0) return [items]
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export function useContestCardMeta({
  contests,
  studyPlans,
  contestCardContestId,
  activeStudyPlanContestId,
  planContestId,
  wizardSelectedContestId,
  contestCardLookupNames,
  contestCardHasLookupContext,
}: UseContestCardMetaParams) {
  const [contestCardMetaById, setContestCardMetaById] = useState<Record<string, ContestCardMeta>>(
    {},
  )
  const [contestCardMetaHydrating, setContestCardMetaHydrating] = useState(false)
  const [contestCardMetaResolved, setContestCardMetaResolved] = useState(false)
  const [brokenContestImageSrcMap, setBrokenContestImageSrcMap] = useState<Record<string, true>>(
    {},
  )

  const contestCardMetaByIdRef = useRef<Record<string, ContestCardMeta>>({})
  const contestCardMetaLoadingRef = useRef<Set<string>>(new Set())
  const contestCardMetaDetailLoadedRef = useRef<Set<string>>(new Set())
  const contestCardPublicDetailLoadedRef = useRef<Set<string>>(new Set())
  const contestCardLookupByNameRef = useRef<Map<string, string | null>>(new Map())

  useEffect(() => {
    contestCardMetaByIdRef.current = contestCardMetaById
  }, [contestCardMetaById])

  const hydrateContestIds = async (
    contestIds: string[],
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<void> => {
    const ids = contestIds
      .map((value) => value.trim())
      .filter((value, index, list) => value.length > 0 && list.indexOf(value) === index)
    if (!ids.length) return

    const pendingIds = ids.filter((contestId) => {
      const alreadyLoading = contestCardMetaLoadingRef.current.has(contestId)
      return !alreadyLoading
    })
    if (!pendingIds.length) return

    pendingIds.forEach((contestId) => contestCardMetaLoadingRef.current.add(contestId))

    const withRequestTimeout = async <T,>(
      runRequest: (signal: AbortSignal) => Promise<T>,
      timeoutMs = options?.timeoutMs ?? 8000,
    ) => {
      const timeoutAbortController = new AbortController()
      const onAbort = () => timeoutAbortController.abort()
      options?.signal?.addEventListener("abort", onAbort)
      const timeoutId = setTimeout(() => timeoutAbortController.abort(), timeoutMs)
      try {
        return await runRequest(timeoutAbortController.signal)
      } finally {
        clearTimeout(timeoutId)
        options?.signal?.removeEventListener("abort", onAbort)
      }
    }

    try {
      const entries: Array<{ contestId: string; meta: ContestCardMeta }> = []
      const chunks = chunkArray(pendingIds, 20)

      for (const contestIdsChunk of chunks) {
        if (options?.signal?.aborted) break
        const params = new URLSearchParams({
          view: "summary",
          page: "1",
          page_size: String(Math.max(1, contestIdsChunk.length)),
          ids: contestIdsChunk.join(","),
        })
        try {
          const response = await withRequestTimeout(
            (signal) =>
              fetchContestDetail(`/contests?${params.toString()}`, {
                cache: "no-store",
                signal,
              }),
            5000,
          )
          const payloadList = extractContestDetailList(response)
          for (const payload of payloadList) {
            const meta = buildContestCardMetaFromDetail(payload)
            if (!meta) continue
            entries.push({ contestId: meta.id, meta })
          }
        } catch {
          // Ignore batch failures and keep existing cache.
        }
      }

      if (!entries.length) return

      setContestCardMetaById((prev) => {
        let changed = false
        const next = { ...prev }
        for (const entry of entries) {
          const current = next[entry.contestId]
          const merged = mergeContestMeta(current, entry.meta)
          if (!current || hasMetaChanged(current, merged)) {
            next[entry.contestId] = merged
            changed = true
          }
        }
        return changed ? next : prev
      })

      entries.forEach((entry) => contestCardMetaDetailLoadedRef.current.add(entry.contestId))
    } finally {
      pendingIds.forEach((contestId) => {
        contestCardMetaLoadingRef.current.delete(contestId)
      })
    }
  }

  const hydrateContestIdFromPublicDetail = async (
    contestId: string,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<void> => {
    const normalizedContestId = contestId.trim()
    if (!normalizedContestId) return
    if (contestCardPublicDetailLoadedRef.current.has(normalizedContestId)) return
    if (contestCardMetaLoadingRef.current.has(normalizedContestId)) return

    contestCardMetaLoadingRef.current.add(normalizedContestId)

    const withRequestTimeout = async <T,>(
      runRequest: (signal: AbortSignal) => Promise<T>,
      timeoutMs = options?.timeoutMs ?? 6000,
    ) => {
      const timeoutAbortController = new AbortController()
      const onAbort = () => timeoutAbortController.abort()
      options?.signal?.addEventListener("abort", onAbort)
      const timeoutId = setTimeout(() => timeoutAbortController.abort(), timeoutMs)
      try {
        return await runRequest(timeoutAbortController.signal)
      } finally {
        clearTimeout(timeoutId)
        options?.signal?.removeEventListener("abort", onAbort)
      }
    }

    try {
      const response = await withRequestTimeout(
        (signal) =>
          fetchContestDetail(`/public/contests/${normalizedContestId}`, {
            cache: "no-store",
            signal,
          }),
        6000,
      )
      const payload = extractContestDetailList(response)[0] ?? null
      if (!payload) return
      const incoming = buildContestCardMetaFromDetail(payload, normalizedContestId)
      if (!incoming) return

      setContestCardMetaById((prev) => {
        const current = prev[normalizedContestId]
        const merged = mergeContestMeta(current, incoming)
        if (!current || hasMetaChanged(current, merged)) {
          return { ...prev, [normalizedContestId]: merged }
        }
        return prev
      })

      contestCardPublicDetailLoadedRef.current.add(normalizedContestId)
      const mergedEntry = mergeContestMeta(contestCardMetaByIdRef.current[normalizedContestId], incoming)
      if (hasRichContestMeta(mergedEntry)) {
        contestCardMetaDetailLoadedRef.current.add(normalizedContestId)
      }
    } catch {
      // Silent fallback failure; sidebar keeps existing cached values.
    } finally {
      contestCardMetaLoadingRef.current.delete(normalizedContestId)
    }
  }

  // Merge contest list data into the metadata cache
  useEffect(() => {
    if (!contests.length) return
    setContestCardMetaById((prev) => {
      let changed = false
      const next = { ...prev }
      for (const contest of contests) {
        const contestId = contest.id?.trim()
        if (!contestId) continue
        const incoming = buildContestCardMetaFromContestOption(contest)
        const current = next[contestId]
        const merged = mergeContestMeta(current, incoming)
        if (!current || hasMetaChanged(current, merged)) {
          next[contestId] = merged
          changed = true
        }
        if (hasRichContestMeta(merged)) {
          contestCardMetaDetailLoadedRef.current.add(contestId)
        }
      }
      return changed ? next : prev
    })
  }, [contests])

  // Merge study plan contest data into the metadata cache
  useEffect(() => {
    if (!studyPlans.length) return
    const mappedEntries = studyPlans
      .map((planEntry) => buildContestCardMetaFromStudyPlan(planEntry))
      .filter((entry): entry is ContestCardMeta => Boolean(entry))
    if (!mappedEntries.length) return
    setContestCardMetaById((prev) => {
      let changed = false
      const next = { ...prev }
      for (const entry of mappedEntries) {
        const current = next[entry.id]
        const merged = mergeContestMeta(current, entry)
        if (!current || hasMetaChanged(current, merged)) {
          next[entry.id] = merged
          changed = true
        }
        if (hasRichContestMeta(merged)) {
          contestCardMetaDetailLoadedRef.current.add(entry.id)
        }
      }
      return changed ? next : prev
    })
  }, [studyPlans])

  // Hydrate contest card metadata for current context
  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    const withRequestTimeout = async <T,>(
      runRequest: (signal: AbortSignal) => Promise<T>,
      timeoutMs = 8000,
    ): Promise<T> => {
      const timeoutAbortController = new AbortController()
      const onAbort = () => timeoutAbortController.abort()
      controller.signal.addEventListener("abort", onAbort)
      const timeoutId = setTimeout(() => timeoutAbortController.abort(), timeoutMs)
      try {
        return await runRequest(timeoutAbortController.signal)
      } finally {
        clearTimeout(timeoutId)
        controller.signal.removeEventListener("abort", onAbort)
      }
    }

    const loadContestCardMeta = async () => {
      if (!contestCardHasLookupContext) {
        if (!cancelled) {
          setContestCardMetaHydrating(false)
          setContestCardMetaResolved(true)
        }
        return
      }

      if (!cancelled) {
        setContestCardMetaHydrating(true)
        setContestCardMetaResolved(false)
      }

      const resolvedContestIds = [
        contestCardContestId,
        activeStudyPlanContestId,
        planContestId,
        wizardSelectedContestId,
      ]
        .map((value) => value?.trim() ?? "")
        .filter((value, index, list) => value.length > 0 && list.indexOf(value) === index)

      if (!resolvedContestIds.length && contestCardLookupNames.length) {
        for (const candidateName of contestCardLookupNames) {
          if (cancelled) return
          const normalizedCandidate = normalizeContestLookup(candidateName)
          if (!normalizedCandidate) continue

          if (contestCardLookupByNameRef.current.has(normalizedCandidate)) {
            const cachedContestId = contestCardLookupByNameRef.current.get(normalizedCandidate)
            if (cachedContestId) {
              resolvedContestIds.push(cachedContestId)
              break
            }
          }

          try {
            const searchResponse = await withRequestTimeout<{
              data?: ContestDetailResponse[] | null
            }>(
              (signal) =>
                searchContestDetails(
                  { view: "summary", page: 1, page_size: 15, q: candidateName },
                  { cache: "no-store", signal },
                ),
            )
            const searchList = Array.isArray(searchResponse.data) ? searchResponse.data : []
            const exactMatch =
              searchList.find((entry) => {
                const entryName = (entry.title ?? entry.nome ?? "").trim()
                return normalizeContestLookup(entryName) === normalizedCandidate
              }) ?? null
            const looseMatch =
              searchList.find((entry) => {
                const entryName = normalizeContestLookup(entry.title ?? entry.nome ?? "")
                return Boolean(
                  entryName &&
                    (entryName.includes(normalizedCandidate) ||
                      normalizedCandidate.includes(entryName)),
                )
              }) ?? null
            const matched = exactMatch ?? looseMatch
            const matchedContestId = matched?.id?.trim() || null
            if (matchedContestId) {
              contestCardLookupByNameRef.current.set(normalizedCandidate, matchedContestId)
              resolvedContestIds.push(matchedContestId)
              break
            }
            contestCardLookupByNameRef.current.delete(normalizedCandidate)
          } catch {
            contestCardLookupByNameRef.current.delete(normalizedCandidate)
          }
        }
      }

      const contestIds = resolvedContestIds.filter(
        (value, index, list) => value.length > 0 && list.indexOf(value) === index,
      )
      if (!contestIds.length) {
        if (!cancelled) {
          setContestCardMetaHydrating(false)
          setContestCardMetaResolved(true)
        }
        return
      }

      const pendingIds = contestIds.filter((contestId) => {
        const cachedMeta = contestCardMetaByIdRef.current[contestId]
        const sourceContest =
          contests.find((contest) => (contest.id?.trim() ?? '') === contestId) ?? null
        const sourceMeta = sourceContest ? buildContestCardMetaFromContestOption(sourceContest) : null
        const hasRichMeta = hasRichContestMeta(cachedMeta) || hasRichContestMeta(sourceMeta ?? undefined)
        const hasDetailedMeta = contestCardMetaDetailLoadedRef.current.has(contestId) || hasRichMeta
        return (!hasRichMeta || !hasDetailedMeta) && !contestCardMetaLoadingRef.current.has(contestId)
      })

      if (pendingIds.length) {
        await hydrateContestIds(pendingIds, { signal: controller.signal, timeoutMs: 6000 })
      }

      const focusedContestId =
        (wizardSelectedContestId ?? contestCardContestId ?? activeStudyPlanContestId ?? planContestId ?? "")
          .trim()
      const focusedContestSource =
        focusedContestId.length > 0
          ? contests.find((contest) => (contest.id?.trim() ?? '') === focusedContestId) ?? null
          : null
      const focusedContestMeta =
        focusedContestId.length > 0 ? contestCardMetaByIdRef.current[focusedContestId] : undefined
      const focusedContestSourceMeta = focusedContestSource
        ? buildContestCardMetaFromContestOption(focusedContestSource)
        : null
      const focusedContestHasDetailedMeta =
        focusedContestId.length > 0 &&
        (contestCardMetaDetailLoadedRef.current.has(focusedContestId) ||
          hasRichContestMeta(focusedContestMeta) ||
          hasRichContestMeta(focusedContestSourceMeta ?? undefined))
      const focusedContestNeedsFallback =
        focusedContestId.length > 0 && !focusedContestHasDetailedMeta
      if (focusedContestNeedsFallback && !controller.signal.aborted) {
        await hydrateContestIdFromPublicDetail(focusedContestId, {
          signal: controller.signal,
          timeoutMs: 6000,
        })
      }

      if (!cancelled) {
        const hasInFlightRequest = contestIds.some((contestId) =>
          contestCardMetaLoadingRef.current.has(contestId),
        )
        setContestCardMetaHydrating(hasInFlightRequest)
        setContestCardMetaResolved(!hasInFlightRequest)
      }
    }

    void loadContestCardMeta()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    contestCardContestId,
    activeStudyPlanContestId,
    planContestId,
    wizardSelectedContestId,
    contestCardLookupNames,
    contestCardHasLookupContext,
  ])

  const markContestImageAsBroken = (imageSrc?: string | null) => {
    const key = (imageSrc ?? "").trim()
    if (!key) return
    setBrokenContestImageSrcMap((prev) => {
      if (prev[key]) return prev
      return { ...prev, [key]: true }
    })
  }

  return {
    contestCardMetaById,
    contestCardMetaByIdRef,
    contestCardMetaHydrating,
    contestCardMetaResolved,
    brokenContestImageSrcMap,
    markContestImageAsBroken,
  }
}
