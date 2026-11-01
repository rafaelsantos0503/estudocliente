/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { ScannerPageContent } from "@/app/(menuWide)/scanner/ScannerPageContent"
import { scannerAnalysisFixtures, scannerContestFixtures } from "@/app/(menuWide)/scanner/utils/scanner.fixtures"
import {
  normalizeScannerAnalysis,
  normalizeScannerContestOption,
} from "@/app/(menuWide)/scanner/utils/scanner.transforms"
import type { ScannerDataSource } from "@/app/(menuWide)/scanner/types/scanner"

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const normalizeText = (value: string | null | undefined) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

const baseContests = scannerContestFixtures
  .slice(0, 2)
  .map(normalizeScannerContestOption)

const baseAnalysis = normalizeScannerAnalysis(
  scannerAnalysisFixtures["pc-sp-investigador-2025"],
)

const createDataSource = (overrides?: {
  listContests?: () => Promise<ReturnType<typeof normalizeScannerContestOption>[]>
  getAnalysis?: (contestId: string) => Promise<typeof baseAnalysis>
}): ScannerDataSource => ({
  listContests:
    overrides?.listContests ??
    (async () => baseContests),
  getAnalysis:
    overrides?.getAnalysis ??
    (async () => baseAnalysis),
})

const renderPage = (dataSource: ScannerDataSource) => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  act(() => {
    root.render(<ScannerPageContent dataSource={dataSource} />)
  })

  return { container, root }
}

const setInputValue = (input: HTMLInputElement, value: string) => {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set

  nativeInputValueSetter?.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

describe("Scanner page", () => {
  afterEach(() => {
    document.body.innerHTML = ""
    jest.restoreAllMocks()
  })

  it("carrega concursos mockados, mantém estado vazio inicial e filtra a busca local", async () => {
    const { container } = renderPage(createDataSource())

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    expect(container.querySelector('[data-testid="scanner-empty-state"]')).not.toBeNull()

    const searchInput = container.querySelector("#scanner-search") as HTMLInputElement | null
    expect(searchInput).not.toBeNull()

    act(() => {
      if (!searchInput) return
      setInputValue(searchInput, "federal")
    })

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    expect(
      container.querySelector('[data-testid="scanner-contest-option-pf-agente-2024"]'),
    ).not.toBeNull()
    expect(
      container.querySelector('[data-testid="scanner-contest-option-pc-sp-investigador-2025"]'),
    ).toBeNull()
  })

  it("renderiza loading da análise, abre o comparativo e expande a lista de matérias", async () => {
    const dataSource = createDataSource({
      getAnalysis: async () => {
        await flushPromises()
        return baseAnalysis
      },
    })

    const { container } = renderPage(dataSource)

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    const contestButton = container.querySelector(
      '[data-testid="scanner-contest-option-pc-sp-investigador-2025"]',
    ) as HTMLButtonElement | null

    expect(contestButton).not.toBeNull()

    act(() => {
      contestButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(container.querySelector('[data-testid="scanner-loading-state"]')).not.toBeNull()

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    expect(container.querySelector('[data-testid="scanner-loaded-state"]')).not.toBeNull()
    expect(normalizeText(container.textContent)).toContain("pc sp · investigador")
    expect(normalizeText(container.textContent)).not.toContain("criminologia")

    const expandButton = container.querySelector(
      '[data-testid="scanner-expand-subjects"]',
    ) as HTMLButtonElement | null

    expect(expandButton).not.toBeNull()

    act(() => {
      expandButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(normalizeText(container.textContent)).toContain("criminologia")
    expect(normalizeText(expandButton?.textContent)).toContain("mostrar menos")
  })

  it("exibe estado de erro quando a análise falha", async () => {
    const dataSource = createDataSource({
      getAnalysis: async () => {
        throw new Error("Falha intencional do provider")
      },
    })

    const { container } = renderPage(dataSource)

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    const contestButton = container.querySelector(
      '[data-testid="scanner-contest-option-pc-sp-investigador-2025"]',
    ) as HTMLButtonElement | null

    act(() => {
      contestButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    expect(container.querySelector('[data-testid="scanner-error-state"]')).not.toBeNull()
    expect(normalizeText(container.textContent)).toContain("falha intencional do provider")
  })
})
