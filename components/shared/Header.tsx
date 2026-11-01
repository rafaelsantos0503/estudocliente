import { env } from "@/lib/env"

type HeaderProps = {
  title?: string
  subtitle?: string
}

export function Header({
  title = env.NEXT_PUBLIC_APP_NAME,
  subtitle = "Hello World",
}: HeaderProps) {
  return (
    <header>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  )
}