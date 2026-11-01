/** @jest-environment jsdom */

import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { LeftSidebar } from "@/components/layout/LeftSidebar"
import { apiFetch } from "@/lib/http"
import { getJwtRoleId } from "@/lib/jwt"

jest.mock("@/lib/http", () => ({
  apiFetch: jest.fn(),
}))

jest.mock("@/lib/jwt", () => ({
  getJwtRoleId: jest.fn(),
  getJwtSubject: jest.fn(() => "marketing-user"),
}))

jest.mock("next/navigation", () => ({
  usePathname: () => "/",
}))

jest.mock("next/image", () => {
  const MockedImage = (props: Record<string, unknown>) => {
    const { fill: _fill, priority: _priority, unoptimized: _unoptimized, ...rest } = props
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img {...rest} />
  }

  return {
    __esModule: true,
    default: MockedImage,
  }
})

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, prefetch: _prefetch, ...props }: Record<string, unknown>) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}))

jest.mock("@/components/notifications/AlertsMenu", () => ({
  AlertsMenu: () => <div data-testid="alerts-menu" />,
}))

jest.mock("@/components/layout/RightSidebar", () => ({
  RightSidebar: () => <div data-testid="right-sidebar" />,
}))

jest.mock("@/hooks/use-theme", () => ({
  useTheme: () => ({
    theme: "light",
    toggleTheme: jest.fn(),
  }),
}))

jest.mock("@/components/landing/header/UserProfileMenu", () => ({
  UserProfileMenu: () => <div data-testid="user-profile-menu" />,
}))

const apiFetchMock = apiFetch as jest.Mock
const getJwtRoleIdMock = getJwtRoleId as jest.Mock
const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0))

const renderLeftSidebar = () => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  const root = createRoot(container)

  act(() => {
    root.render(<LeftSidebar />)
  })

  return { container, root }
}

describe("LeftSidebar Scanner state", () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
    apiFetchMock.mockResolvedValue({ data: [], pagination: { total: 0 } })
    getJwtRoleIdMock.mockReturnValue(1)
    window.localStorage.clear()
    window.localStorage.setItem(
      "qs_user_session",
      JSON.stringify({
        accessToken: "marketing-token",
        expiresAt: "2099-01-01T00:00:00.000Z",
      }),
    )
    window.localStorage.setItem(
      "qs_user_profile_v1",
      JSON.stringify({
        nomeCompleto: "Equipe Marketing",
      }),
    )
  })

  afterEach(() => {
    document.body.innerHTML = ""
    jest.restoreAllMocks()
  })

  it("renderiza Scanner como item coming soon", async () => {
    const { container } = renderLeftSidebar()

    await act(async () => {
      await flushPromises()
      await flushPromises()
    })

    const scannerLinks = Array.from(
      container.querySelectorAll('a[aria-label="Scanner"]'),
    ) as HTMLAnchorElement[]

    expect(scannerLinks.length).toBeGreaterThan(0)
    expect(scannerLinks.every((link) => link.getAttribute("href") === "#")).toBe(true)
    expect(
      scannerLinks.every((link) => link.getAttribute("aria-disabled") === "true"),
    ).toBe(true)
    expect(container.textContent).toContain("EM BREVE")
  })
})
