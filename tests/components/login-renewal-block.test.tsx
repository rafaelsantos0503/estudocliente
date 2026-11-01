/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { LoginMenu } from "@/components/landing/header/LoginMenu"
import { apiFetch, ApiError } from "@/lib/http"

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
  usePathname: () => "/login",
}))

jest.mock("next/image", () => {
  const MockedImage = (props: Record<string, unknown>) => {
    const { fill: _fill, unoptimized: _unoptimized, priority: _priority, ...rest } = props
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img {...rest} />
  }

  return {
    __esModule: true,
    default: MockedImage,
  }
})

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}))

const apiFetchMock = apiFetch as jest.Mock

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))
const normalizeText = (value: string | null | undefined) =>
  (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

const renderMenu = () => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  act(() => {
    root.render(<LoginMenu mode="page" />)
  })

  return { container, root }
}

describe("Login renewal block", () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
    window.localStorage.clear()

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

  it("opens blocking renewal modal when login is denied by renewal rule", async () => {
    apiFetchMock.mockRejectedValueOnce(
      new ApiError(403, "SUBSCRIPTION_RENEWAL_REQUIRED", "Sua assinatura precisa ser renovada.", {
        renewal_required: true,
        renewal_path: "/renovar",
        email: "qa.renovacao@estudo.local",
        reason: "expired",
      }),
    )

    const { container } = renderMenu()

    const emailInput = container.querySelector('#loginEmail') as HTMLInputElement | null
    const passwordInput = container.querySelector('#loginPassword') as HTMLInputElement | null
    const form = container.querySelector("form.login-form") as HTMLFormElement | null

    expect(emailInput).not.toBeNull()
    expect(passwordInput).not.toBeNull()
    expect(form).not.toBeNull()

    act(() => {
      if (emailInput) {
        emailInput.value = "qa.renovacao@estudo.local"
        emailInput.dispatchEvent(new Event("input", { bubbles: true }))
        emailInput.dispatchEvent(new Event("change", { bubbles: true }))
      }
      if (passwordInput) {
        passwordInput.value = "123"
        passwordInput.dispatchEvent(new Event("input", { bubbles: true }))
      }
    })

    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
      await flushPromises()
      await flushPromises()
    })

    const normalizedText = normalizeText(container.textContent)
    expect(normalizedText).toContain("renovacao necessaria")
    expect(normalizedText).toContain("sua assinatura precisa de renovacao para continuar")
    expect(normalizedText).toContain("qa.renovacao@estudo.local")

    const renewalButton = Array.from(container.querySelectorAll("button")).find((button) =>
      normalizeText(button.textContent).includes("ir para renovacao"),
    )

    expect(renewalButton).toBeDefined()

    await act(async () => {
      renewalButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      await flushPromises()
    })

    expect(window.location.assign).toHaveBeenCalledWith(
      "/renovar?email=qa.renovacao%40estudo.local&reason=expired",
    )
  })
})
