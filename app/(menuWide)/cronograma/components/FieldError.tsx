"use client"

export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-small text-[rgba(185,28,28,1)]">{message}</p>
}
