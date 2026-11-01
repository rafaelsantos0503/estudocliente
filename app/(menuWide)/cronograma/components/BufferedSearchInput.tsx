"use client"

import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from "react"

type BufferedSearchInputProps = Omit<ComponentPropsWithoutRef<"input">, "value" | "onChange"> & {
  value: string
  onCommit: (nextValue: string) => void
  commitDelayMs?: number
}

export const BufferedSearchInput = ({
  value,
  onCommit,
  commitDelayMs = 180,
  ...props
}: BufferedSearchInputProps) => {
  const [draftValue, setDraftValue] = useState(value)
  const onCommitRef = useRef(onCommit)

  useEffect(() => {
    onCommitRef.current = onCommit
  }, [onCommit])

  useEffect(() => {
    setDraftValue(value)
  }, [value])

  useEffect(() => {
    if (draftValue === value) return
    const timer = window.setTimeout(() => {
      onCommitRef.current(draftValue)
    }, commitDelayMs)
    return () => window.clearTimeout(timer)
  }, [draftValue, value, commitDelayMs])

  return (
    <input {...props} value={draftValue} onChange={(event) => setDraftValue(event.target.value)} />
  )
}
