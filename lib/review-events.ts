export const REVIEW_QUEUE_UPDATED_EVENT = "qs-review-queue-updated"

type ReviewQueueUpdatedDetail = {
  total?: number
}

export const dispatchReviewQueueUpdatedEvent = (detail?: ReviewQueueUpdatedDetail) => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent<ReviewQueueUpdatedDetail>(REVIEW_QUEUE_UPDATED_EVENT, { detail }))
}
