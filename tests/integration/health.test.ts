import { GET } from "@/app/api/health/route"

describe("health route", () => {
  it("returns ok status", async () => {
    const response = GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.status).toBe("ok")
  })
})