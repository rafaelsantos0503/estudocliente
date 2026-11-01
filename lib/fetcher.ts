import { env } from "@/lib/env"

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}

function getNodeApiBaseUrl() {
  if (!env.NEXT_PUBLIC_NODE_API_URL) {
    throw new Error("NEXT_PUBLIC_NODE_API_URL is not set")
  }

  return env.NEXT_PUBLIC_NODE_API_URL
}

export async function fetchNodeJson<T>(path: string, init?: RequestInit) {
  const url = new URL(path, getNodeApiBaseUrl())
  return fetchJson<T>(url, init)
}
