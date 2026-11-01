import { shouldUseCheckoutForSubscription } from "@/components/account/PlanosPage"

describe("planos renewal branching", () => {
  it("routes inactive and cancelled states to checkout flow", () => {
    expect(
      shouldUseCheckoutForSubscription({
        id: "sub-1",
        status: "inactive",
        trial_ends_at: null,
        current_period_start: null,
        current_period_end: null,
        cancel_at_period_end: false,
        canceled_at: null,
        mp_preapproval_id: null,
        provider_status: null,
        checkout_external_reference: null,
      }),
    ).toBe(true)

    expect(
      shouldUseCheckoutForSubscription({
        id: "sub-1",
        status: "cancelled",
        trial_ends_at: null,
        current_period_start: null,
        current_period_end: null,
        cancel_at_period_end: false,
        canceled_at: null,
        mp_preapproval_id: null,
        provider_status: null,
        checkout_external_reference: null,
      }),
    ).toBe(true)
  })

  it("keeps active and trial states on change-plan flow", () => {
    expect(
      shouldUseCheckoutForSubscription({
        id: "sub-1",
        status: "active",
        trial_ends_at: null,
        current_period_start: null,
        current_period_end: null,
        cancel_at_period_end: false,
        canceled_at: null,
        mp_preapproval_id: null,
        provider_status: null,
        checkout_external_reference: null,
      }),
    ).toBe(false)

    expect(
      shouldUseCheckoutForSubscription({
        id: "sub-1",
        status: "trial",
        trial_ends_at: null,
        current_period_start: null,
        current_period_end: null,
        cancel_at_period_end: false,
        canceled_at: null,
        mp_preapproval_id: null,
        provider_status: null,
        checkout_external_reference: null,
      }),
    ).toBe(false)
  })
})
