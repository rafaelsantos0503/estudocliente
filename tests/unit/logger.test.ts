import { logger } from "@/lib/logger"

describe("logger", () => {
  it("writes info logs", () => {
    const spy = jest.spyOn(console, "info").mockImplementation(() => {})

    logger.info("hello")

    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})