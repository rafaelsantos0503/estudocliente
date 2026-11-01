import {
  SCANNER_MOCK_ANALYSIS_DELAY_MS,
  SCANNER_MOCK_LIST_DELAY_MS,
} from "../scanner.constants"
import { scannerAnalysisFixtures, scannerContestFixtures } from "./scanner.fixtures"
import { normalizeScannerAnalysis, normalizeScannerContestOption } from "./scanner.transforms"
import type { ScannerDataSource } from "../types/scanner"

type MockScannerDataSourceOptions = {
  listDelayMs?: number
  analysisDelayMs?: number
}

const wait = async (durationMs: number) => {
  await new Promise((resolve) => {
    window.setTimeout(resolve, durationMs)
  })
}

export const createMockScannerDataSource = (
  options: MockScannerDataSourceOptions = {},
): ScannerDataSource => {
  const listDelayMs = options.listDelayMs ?? SCANNER_MOCK_LIST_DELAY_MS
  const analysisDelayMs = options.analysisDelayMs ?? SCANNER_MOCK_ANALYSIS_DELAY_MS

  return {
    async listContests() {
      await wait(listDelayMs)
      return scannerContestFixtures.map(normalizeScannerContestOption)
    },
    async getAnalysis(contestId) {
      await wait(analysisDelayMs)
      const payload = scannerAnalysisFixtures[contestId]
      if (!payload) {
        throw new Error("Não foi possível carregar a prévia do concurso selecionado.")
      }
      return normalizeScannerAnalysis(payload)
    },
  }
}

export const mockScannerDataSource = createMockScannerDataSource()
