/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import PlanosPage from "../../components/account/PlanosPage"
import { apiFetch } from "@/lib/http"

jest.mock("@/lib/http", () => ({
  apiFetch: jest.fn(),
  ApiError: class ApiError extends Error {
    status: number
    code?: string
    details?: unknown
    constructor(status: number, code: string | undefined, message: string, details?: unknown) {
      super(message)
      this.status = status
      this.code = code
      this.details = details
    }
  },
}))

jest.mock("sonner", () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}))

const apiFetchMock = apiFetch as jest.Mock

const plansResponse = {
  plans: [
    {
      code: "essential",
      name: "Essencial",
      monthly_price: 29.9,
      annual_price: 299,
      currency: "BRL",
      features: {
        careers_limit: 2,
        simulations_per_week: 3,
        reports_limit_type: "MONTHLY",
      },
      is_active: true,
      sort_order: 1,
    },
    {
      code: "premium",
      name: "Premium",
      monthly_price: 49.9,
      annual_price: 499,
      currency: "BRL",
      features: {
        careers_limit: 4,
        simulations_per_week: 5,
        reports_limit_type: "WEEKLY",
      },
      is_active: true,
      sort_order: 2,
    },
  ],
}

const subscriptionResponse = {
  subscription: {
    id: "sub-1",
    status: "active",
    trial_ends_at: null as string | null,
    current_period_start: "2025-01-01T00:00:00.000Z",
    current_period_end: "2025-02-01T00:00:00.000Z",
    cancel_at_period_end: false,
    canceled_at: null,
    billing_period: "MONTHLY",
    last_plan_change_at: null,
    mp_preapproval_id: "pre-123",
    provider_status: "authorized",
    checkout_external_reference: "sub-1",
  },
  plan: {
    id: "plan-1",
    code: "essential",
    name: "Essencial",
    billing_period: "MONTHLY",
    price: 29.9,
    currency: "BRL",
    features: {
      careers_limit: 2,
      simulations_per_week: 3,
      reports_limit_type: "MONTHLY",
    },
  },
  pending_change: null,
  last_plan_change_at: null,
  payments: [
    {
      mp_payment_id: "pay-1",
      status: "approved",
      paid_at: "2025-01-15T12:00:00.000Z",
      amount: 29.9,
      currency: "BRL",
      created_at: "2025-01-15T12:00:00.000Z",
    },
  ],
  server_time: "2025-01-15T12:00:00.000Z",
}

const paymentsPage1Response = {
  payments: [
    {
      mp_payment_id: "pay-1",
      status: "approved",
      paid_at: "2025-01-15T12:00:00.000Z",
      amount: 29.9,
      currency: "BRL",
      created_at: "2025-01-15T12:00:00.000Z",
    },
  ],
  pagination: {
    page: 1,
    page_size: 10,
    total: 2,
    total_pages: 2,
  },
  filters: {
    from: null,
    to: null,
    status: [],
  },
  server_time: "2025-01-15T12:00:00.000Z",
}

const paymentsPage2Response = {
  payments: [
    {
      mp_payment_id: "pay-2",
      status: "pending",
      paid_at: "2025-01-01T12:00:00.000Z",
      amount: 39.9,
      currency: "BRL",
      created_at: "2025-01-01T12:00:00.000Z",
    },
  ],
  pagination: {
    page: 2,
    page_size: 10,
    total: 2,
    total_pages: 2,
  },
  filters: {
    from: null,
    to: null,
    status: [],
  },
  server_time: "2025-01-15T12:00:00.000Z",
}

const renderPage = (props: React.ComponentProps<typeof PlanosPage> = {}) => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(<PlanosPage {...props} />)
  })
  return { container, root }
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const renderWithData = async (
  subscriptionData = subscriptionResponse,
  plansData = plansResponse,
  paymentsData = paymentsPage1Response,
) => {
  apiFetchMock.mockResolvedValue(paymentsData).mockResolvedValueOnce(subscriptionData).mockResolvedValueOnce(plansData)
  const { container } = renderPage()
  await act(async () => {
    await flushPromises()
  })
  await act(async () => {
    await flushPromises()
  })
  return { container }
}

describe("PlanosPage", () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
    Object.defineProperty(window, "location", {
      value: { assign: jest.fn() },
      writable: true,
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it("renders loading state", () => {
    apiFetchMock.mockImplementation(() => new Promise(() => {}))
    const { container } = renderPage()
    expect(container.querySelector('[data-testid="planos-loading"]')).not.toBeNull()
  })

  it("hides assinatura and pagamentos sections when there is no subscription (trial mode)", async () => {
    apiFetchMock
      .mockResolvedValueOnce({
        subscription: null,
        plan: null,
        pending_change: null,
        last_plan_change_at: null,
        payments: [],
        server_time: "now",
      })
      .mockResolvedValueOnce(plansResponse)
    const { container } = renderPage()
    await act(async () => {
      await flushPromises()
    })
    expect(container.querySelector('[data-testid="trial-banner"]')).toBeNull()
    expect(container.querySelector('[data-testid="subscription-tab"]')).toBeNull()
    expect(container.querySelector('[data-testid="payments-tab"]')).toBeNull()
  })

  it("defaults to monthly and switches to annual", async () => {
    const { container } = await renderWithData()
    const monthlyToggle = container.querySelector(
      '[data-testid="billing-period-mensal"]',
    ) as HTMLButtonElement | null
    const annualToggle = container.querySelector(
      '[data-testid="billing-period-anual"]',
    ) as HTMLButtonElement | null

    expect(monthlyToggle?.getAttribute("aria-checked")).toBe("true")
    expect(annualToggle?.getAttribute("aria-checked")).toBe("false")
    expect(container.querySelector('[data-testid="plan-card-essential_MENSAL"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="plan-card-essential_ANUAL"]')).toBeNull()

    act(() => {
      annualToggle?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })

    expect(container.querySelector('[data-testid="plan-card-essential_MENSAL"]')).toBeNull()
    expect(container.querySelector('[data-testid="plan-card-essential_ANUAL"]')).not.toBeNull()
  })

  it("marks current plan as disabled", async () => {
    const { container } = await renderWithData()
    const currentButton = container.querySelector(
      '[data-testid="select-plan-essential_MENSAL"]',
    ) as HTMLButtonElement | null
    expect(currentButton).not.toBeNull()
    expect(currentButton?.disabled).toBe(true)
    expect(currentButton?.textContent).toContain("Plano atual")
  })

  it("switches to payments tab", async () => {
    const { container } = await renderWithData()
    const paymentsTab = container.querySelector(
      '[data-testid="payments-tab"]',
    ) as HTMLButtonElement | null

    const subscriptionPanel = container.querySelector("#subscription-panel")
    const paymentsPanel = container.querySelector("#payments-panel")
    expect(subscriptionPanel).not.toBeNull()
    expect(subscriptionPanel?.hasAttribute("hidden")).toBe(false)
    expect(paymentsPanel).not.toBeNull()
    expect(paymentsPanel?.hasAttribute("hidden")).toBe(true)

    act(() => {
      paymentsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })
    await act(async () => {
      await flushPromises()
    })

    expect(subscriptionPanel?.hasAttribute("hidden")).toBe(true)
    expect(paymentsPanel?.hasAttribute("hidden")).toBe(false)
    expect(paymentsPanel?.textContent).toContain("29,90")
  })

  it("resets active tab when switching from payments-only to subscription-only mode", async () => {
    apiFetchMock
      .mockResolvedValue(paymentsPage1Response)
      .mockResolvedValueOnce(subscriptionResponse)
      .mockResolvedValueOnce(plansResponse)

    const { container, root } = renderPage({ mode: "payments-only" })
    await act(async () => {
      await flushPromises()
    })
    await act(async () => {
      await flushPromises()
    })

    act(() => {
      root.render(<PlanosPage mode="subscription-only" />)
    })
    await act(async () => {
      await flushPromises()
    })

    const subscriptionPanel = container.querySelector("#subscription-panel")
    const paymentsPanel = container.querySelector("#payments-panel")
    expect(subscriptionPanel).not.toBeNull()
    expect(subscriptionPanel?.hasAttribute("hidden")).toBe(false)
    expect(paymentsPanel).not.toBeNull()
    expect(paymentsPanel?.hasAttribute("hidden")).toBe(true)
  })

  it("lazy loads payments only when payments tab is opened", async () => {
    const { container } = await renderWithData()
    expect(apiFetchMock).toHaveBeenCalledTimes(2)

    const paymentsTab = container.querySelector('[data-testid="payments-tab"]') as HTMLButtonElement | null
    act(() => {
      paymentsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })

    expect(apiFetchMock).toHaveBeenCalledTimes(3)
    const thirdCallUrl = String(apiFetchMock.mock.calls[2]?.[0] ?? "")
    expect(thirdCallUrl).toContain("/me/subscription/payments?")
    expect(thirdCallUrl).toContain("page=1")
    expect(thirdCallUrl).toContain("page_size=10")
  })

  it("applies payments filters automatically and sends status mapping to API", async () => {
    const { container } = await renderWithData()
    const paymentsTab = container.querySelector('[data-testid="payments-tab"]') as HTMLButtonElement | null
    act(() => {
      paymentsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })

    const fromInput = container.querySelector('[data-testid="payments-filter-from"]') as HTMLInputElement | null
    const toInput = container.querySelector('[data-testid="payments-filter-to"]') as HTMLInputElement | null
    const statusSelect = container.querySelector('[data-testid="payments-filter-status"]') as HTMLSelectElement | null
    expect(container.querySelector('[data-testid="payments-filter-apply"]')).toBeNull()
    expect(
      Array.from(statusSelect?.querySelectorAll("option") ?? []).map((option) => option.getAttribute("value")),
    ).not.toContain("chargeback")

    act(() => {
      if (fromInput) {
        fromInput.value = "2026-03-01"
        fromInput.dispatchEvent(new Event("input", { bubbles: true }))
        fromInput.dispatchEvent(new Event("change", { bubbles: true }))
      }
      if (toInput) {
        toInput.value = "2026-03-31"
        toInput.dispatchEvent(new Event("input", { bubbles: true }))
        toInput.dispatchEvent(new Event("change", { bubbles: true }))
      }
      if (statusSelect) {
        statusSelect.value = "pending"
        statusSelect.dispatchEvent(new Event("change", { bubbles: true }))
      }
    })
    await act(async () => {
      await flushPromises()
    })

    const lastCallUrl = String(apiFetchMock.mock.calls[apiFetchMock.mock.calls.length - 1]?.[0] ?? "")
    expect(lastCallUrl).toContain("/me/subscription/payments?")
    expect(lastCallUrl).toContain("page=1")
    expect(lastCallUrl).toContain("status=pending%2Cin_process")
  })

  it("navigates payments pagination", async () => {
    apiFetchMock
      .mockResolvedValueOnce(subscriptionResponse)
      .mockResolvedValueOnce(plansResponse)
      .mockResolvedValueOnce(paymentsPage1Response)
      .mockResolvedValueOnce(paymentsPage2Response)
    const { container } = renderPage()
    await act(async () => {
      await flushPromises()
    })
    await act(async () => {
      await flushPromises()
    })

    const paymentsTab = container.querySelector('[data-testid="payments-tab"]') as HTMLButtonElement | null
    act(() => {
      paymentsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })
    await act(async () => {
      await flushPromises()
    })

    const nextButton = container.querySelector('[data-testid="payments-page-next"]') as HTMLButtonElement | null
    expect(container.querySelector('[data-testid="payments-pagination-label"]')?.textContent).toContain("Pagina 1 de 2")

    act(() => {
      nextButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })
    await act(async () => {
      await flushPromises()
    })

    expect(container.querySelector('[data-testid="payments-pagination-label"]')?.textContent).toContain("Pagina 2 de 2")
    const lastCallUrl = String(apiFetchMock.mock.calls[apiFetchMock.mock.calls.length - 1]?.[0] ?? "")
    expect(lastCallUrl).toContain("page=2")
    expect(container.querySelector("#payments-panel")?.textContent).toContain("39,90")
  })

  it("does not render invoice or receipt download actions", async () => {
    const { container } = await renderWithData()
    const paymentsTab = container.querySelector('[data-testid="payments-tab"]') as HTMLButtonElement | null
    act(() => {
      paymentsTab?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await act(async () => {
      await flushPromises()
    })

    const panelText = container.querySelector("#payments-panel")?.textContent ?? ""
    expect(panelText).not.toContain("Baixar fatura")
    expect(panelText).not.toContain("Baixar recibo")
  })

  it("renders plan benefits from landing cards", async () => {
    const { container } = await renderWithData()

    const essentialCard = container.querySelector(
      '[data-testid="plan-card-essential_MENSAL"]',
    )
    const premiumCard = container.querySelector('[data-testid="plan-card-premium_MENSAL"]')

    expect(essentialCard?.textContent).toContain("5.000 quest")
    expect(essentialCard?.textContent).toContain("Relat")
    expect(essentialCard?.textContent).toContain("Banco de quest")
    expect(premiumCard?.textContent).toContain("10.000 quest")
    expect(premiumCard?.textContent).toContain("Relat")
    expect(premiumCard?.textContent).toContain("Favoritos e alertas de concursos")
  })

  it("does not render detailed trial banner copy", async () => {
    const trialEndsAt = new Date(2026, 1, 20, 17, 53, 48).toISOString()
    const trialStartsAt = new Date(2026, 1, 13, 17, 53, 48).toISOString()
    const trialSubscriptionResponse = {
      ...subscriptionResponse,
      subscription: {
        ...subscriptionResponse.subscription,
        status: "trial",
        trial_ends_at: trialEndsAt,
        current_period_start: trialStartsAt,
        current_period_end: trialEndsAt,
      },
    }

    const { container } = await renderWithData(trialSubscriptionResponse)
    expect(container.querySelector('[data-testid="trial-banner"]')).toBeNull()
    expect(container.textContent).not.toContain("Fim do ciclo atual")
    expect(container.textContent).not.toContain("trial contínuo")
    expect(container.textContent).toContain("Trial")
  })

  it("does not render cancel action while subscription is in trial", async () => {
    const now = new Date(2026, 1, 17, 12, 0, 0)
    jest.spyOn(Date, "now").mockReturnValue(now.getTime())

    const trialEndsAt = new Date(2026, 1, 20, 17, 53, 48).toISOString()
    const trialStartsAt = new Date(2026, 1, 13, 17, 53, 48).toISOString()
    const trialSubscriptionResponse = {
      ...subscriptionResponse,
      subscription: {
        ...subscriptionResponse.subscription,
        status: "trial",
        trial_ends_at: trialEndsAt,
        current_period_start: trialStartsAt,
        current_period_end: trialEndsAt,
      },
    }

    const { container } = await renderWithData(trialSubscriptionResponse)
    expect(container.querySelector('[data-testid="subscription-tab"]')).toBeNull()
    expect(container.querySelector('[data-testid="payments-tab"]')).toBeNull()
    expect(container.querySelector('[data-testid="cancel-subscription"]')).toBeNull()
  })

  it("does not show trial state for active subscription with future period end", async () => {
    const now = new Date(2026, 2, 28, 12, 0, 0)
    jest.spyOn(Date, "now").mockReturnValue(now.getTime())

    const activeFutureSubscriptionResponse = {
      ...subscriptionResponse,
      subscription: {
        ...subscriptionResponse.subscription,
        status: "active",
        trial_ends_at: null,
        current_period_start: "2026-03-26T18:29:34.000Z",
        current_period_end: "2026-04-26T18:29:34.000Z",
      },
    }

    const { container } = await renderWithData(activeFutureSubscriptionResponse)
    expect(container.querySelector('[data-testid="trial-banner"]')).toBeNull()
    expect(container.querySelector('[data-testid="subscription-tab"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="payments-tab"]')).not.toBeNull()
  })

  it("blocks upgrade when subscription already has scheduled cancellation", async () => {
    const scheduledCancelResponse = {
      ...subscriptionResponse,
      subscription: {
        ...subscriptionResponse.subscription,
        status: "active",
        cancel_at_period_end: true,
      },
    }

    const { container } = await renderWithData(scheduledCancelResponse)
    const upgradeButton = container.querySelector(
      '[data-testid="select-plan-premium_MENSAL"]',
    ) as HTMLButtonElement | null

    act(() => {
      upgradeButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(container.querySelector('[data-testid="scheduled-cancel-upgrade-modal"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="plan-confirm-modal"]')).toBeNull()
  })
})
