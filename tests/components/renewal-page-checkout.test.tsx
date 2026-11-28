/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import RenewalPage from "@/app/renovar/page"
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

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
  useSearchParams: () => new URLSearchParams("email=qa.renovacao@estudo.local&reason=expired"),
}))

// A página de renovação só existe com a cobrança ligada.
jest.mock("@/lib/features", () => ({
  PAYMENTS_ENABLED: true,
}))

jest.mock("sonner", () => ({
  toast: {
    error: jest.fn(),
  },
}))

const apiFetchMock = apiFetch as jest.Mock

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const renderPage = () => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  act(() => {
    root.render(<RenewalPage />)
  })

  return { container, root }
}

describe("Renewal page checkout", () => {
  beforeEach(() => {
    apiFetchMock.mockReset()

    Object.defineProperty(window, "location", {
      value: {
        assign: jest.fn(),
      },
      writable: true,
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
    document.body.innerHTML = ""
  })

  it("loads plans, preserves email and sends renewalEmail to checkout", async () => {
    apiFetchMock
      .mockResolvedValueOnce({
        plans: [
          {
            code: "essential",
            name: "Essencial",
            monthly_price: 29.9,
            annual_price: null,
            currency: "BRL",
            is_active: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        checkoutUrl: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123",
      })

    const { container } = renderPage()

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    const emailInput = container.querySelector('#renewal-email') as HTMLInputElement | null
    expect(emailInput).not.toBeNull()
    expect(emailInput?.value).toBe("qa.renovacao@estudo.local")
    expect(container.textContent).toContain("5.000 questões respondidas por mês")
    expect(container.textContent).toContain("Relatórios e estatísticas de desempenho (1 geração por concurso por mês)")
    expect(container.textContent).toContain("Banco de questões")

    const checkoutButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Renovar"),
    )

    expect(checkoutButton).toBeDefined()

    await act(async () => {
      checkoutButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      await flushPromises()
      await flushPromises()
    })

    const checkoutCall = apiFetchMock.mock.calls.find(([path]) => path === "/checkout")
    expect(checkoutCall).toBeDefined()

    const checkoutPayload = JSON.parse(checkoutCall?.[1]?.body ?? "{}")
    expect(checkoutPayload).toEqual({
      planCode: "ESSENTIAL_MENSAL",
      renewalEmail: "qa.renovacao@estudo.local",
    })

    expect(window.location.assign).toHaveBeenCalledWith(
      "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=123",
    )
  })
})
