/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import RankingPage from "@/app/(menuWide)/ranking/page"
import { apiFetch } from "@/lib/http"

jest.mock("@/lib/http", () => {
  class MockApiError extends Error {}

  return {
    apiFetch: jest.fn(),
    ApiError: MockApiError,
  }
})

jest.mock("@/components/ranking/leaderboard", () => ({
  LeaderboardPodium: () => <div data-testid="leaderboard-podium" />,
  LeaderboardTable: () => <div data-testid="leaderboard-table" />,
}))

jest.mock("@/components/ranking/user-position", () => ({
  UserPositionPanel: () => <div data-testid="user-position-panel" />,
}))

jest.mock("@/components/ranking/ui/tabs", () => ({
  Tabs: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsList: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
  TabsContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const apiFetchMock = apiFetch as jest.Mock
const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const rankingContest = {
  id: "residencia-2023",
  title: "RESIDÊNCIA EM ENFERMAGEM 2023",
}

const unrelatedContest = {
  id: "petrobras-2026",
  title: "PETROBRAS - 2026",
}

const buildRankingResponse = (contest: { id: string; title: string } | null) => ({
  contest,
  leaderboard: [],
  me: null,
  around: [],
  total_users: 0,
  global: {
    me: null,
    around: [],
    total_users: 0,
  },
})

const renderRankingPage = () => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  act(() => {
    root.render(<RankingPage />)
  })

  return { container, root }
}

const getSelectOptions = (select: HTMLSelectElement) =>
  Array.from(select.options).map((option) => ({
    value: option.value,
    label: option.textContent ?? "",
  }))

describe("RankingPage planned contests filter", () => {
  beforeEach(() => {
    let rankingWithoutContestFilterCalls = 0

    apiFetchMock.mockReset()
    apiFetchMock.mockImplementation(async (input: string) => {
      if (input === "/cronograma/study-plans") {
        return {
          data: [{ contest_id: rankingContest.id }],
        }
      }

      if (input.startsWith("/contests?")) {
        return {
          data: [{ id: rankingContest.id, title: rankingContest.title }],
        }
      }

      if (input === "/ranking") {
        rankingWithoutContestFilterCalls += 1
        if (rankingWithoutContestFilterCalls === 1) {
          return buildRankingResponse(rankingContest)
        }

        return buildRankingResponse(unrelatedContest)
      }

      if (input === `/ranking?contest_id=${rankingContest.id}`) {
        return buildRankingResponse(rankingContest)
      }

      throw new Error(`Unexpected apiFetch call: ${input}`)
    })
  })

  afterEach(() => {
    document.body.innerHTML = ""
    jest.restoreAllMocks()
  })

  it("mantem o select limitado aos concursos do planejamento ao voltar para Todos", async () => {
    const { container, root } = renderRankingPage()

    await act(async () => {
      await flushPromises()
      await flushPromises()
      await flushPromises()
    })

    const select = container.querySelector("#ranking-planned-contest") as HTMLSelectElement | null
    expect(select).not.toBeNull()

    expect(getSelectOptions(select as HTMLSelectElement)).toEqual([
      { value: "", label: "Todos" },
      { value: rankingContest.id, label: rankingContest.title },
    ])

    await act(async () => {
      ;(select as HTMLSelectElement).value = rankingContest.id
      ;(select as HTMLSelectElement).dispatchEvent(new Event("change", { bubbles: true }))
      await flushPromises()
      await flushPromises()
    })

    await act(async () => {
      ;(select as HTMLSelectElement).value = ""
      ;(select as HTMLSelectElement).dispatchEvent(new Event("change", { bubbles: true }))
      await flushPromises()
      await flushPromises()
    })

    expect((select as HTMLSelectElement).value).toBe("")
    expect(getSelectOptions(select as HTMLSelectElement)).toEqual([
      { value: "", label: "Todos" },
      { value: rankingContest.id, label: rankingContest.title },
    ])

    act(() => {
      root.unmount()
    })
  })
})
