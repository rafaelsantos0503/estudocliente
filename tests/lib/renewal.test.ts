import {
  buildRenewalUrl,
  clearRenewalContext,
  parseRenewalDetails,
  readRenewalContext,
  saveRenewalContext,
} from "@/lib/renewal"

const createStorage = () => {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

describe("renewal helpers", () => {
  beforeEach(() => {
    ;(global as any).window = {
      localStorage: createStorage(),
    }
  })

  afterEach(() => {
    delete (global as any).window
  })

  it("parses renewal details and keeps compatibility with legacy reasons", () => {
    expect(
      parseRenewalDetails({
        renewal_required: true,
        renewal_path: "/renovar",
        email: "QA@EXAMPLE.COM",
        reason: "expirada",
      }),
    ).toEqual({
      renewalPath: "/renovar",
      email: "qa@example.com",
      reason: "expired",
    })
  })

  it("builds renewal url with normalized query params", () => {
    const url = buildRenewalUrl({
      renewalPath: "/renovar",
      email: "QA@EXAMPLE.COM",
      reason: "inactive",
    })

    expect(url).toBe("/renovar?email=qa%40example.com&reason=inactive")
  })

  it("saves and reads renewal context in localStorage", () => {
    saveRenewalContext({
      renewalPath: "/renovar",
      email: "qa@example.com",
      reason: "cancelled",
    })

    expect(readRenewalContext()).toEqual({
      renewalPath: "/renovar",
      email: "qa@example.com",
      reason: "cancelled",
    })

    clearRenewalContext()
    expect(readRenewalContext()).toBeNull()
  })
})
