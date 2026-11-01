import {
  countStudySequenceDays,
  hasStudyActivityRecord,
  hasStudySequenceActivity,
} from "@/app/(menuWide)/cronograma/utils/cronograma-sequence"

describe("cronograma sequence helpers", () => {
  it("considers a record active when it has study minutes or answered questions", () => {
    expect(hasStudyActivityRecord({ duration_minutes: 30, questions_count: 0 })).toBe(true)
    expect(hasStudyActivityRecord({ duration_minutes: 0, questions_count: 12 })).toBe(true)
    expect(hasStudyActivityRecord({ duration_minutes: 0, questions_count: 0 })).toBe(false)
  })

  it("treats a day as active when it has planned sessions even without records", () => {
    expect(hasStudySequenceActivity({ plannedCount: 3, records: [] })).toBe(true)
  })

  it("counts active days from planned sessions and valid records without double counting", () => {
    const sequenceDays = countStudySequenceDays([
      { plannedCount: 2, records: [] },
      { plannedCount: 0, records: [{ duration_minutes: 45, questions_count: 0 }] },
      { plannedCount: 1, records: [{ duration_minutes: 0, questions_count: 20 }] },
      { plannedCount: 0, records: [{ duration_minutes: 0, questions_count: 0 }] },
      { plannedCount: 0, records: [] },
    ])

    expect(sequenceDays).toBe(3)
  })
})
