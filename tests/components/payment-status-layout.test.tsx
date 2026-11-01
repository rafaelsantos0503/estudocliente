import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { PaymentStatusLayout } from "@/app/(routes)/pagamento/_components/PaymentStatusLayout"

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...props
  }: {
    href: string
    children: React.ReactNode
    [key: string]: unknown
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

jest.mock("lucide-react", () => {
  const buildIcon =
    (name: string) =>
    ({ className }: { className?: string }) =>
      <svg data-icon={name} className={className} />

  return {
    ArrowRight: buildIcon("arrow-right"),
    Check: buildIcon("check"),
    Clock: buildIcon("clock"),
    Mail: buildIcon("mail"),
    X: buildIcon("x"),
  }
})

describe("PaymentStatusLayout", () => {
  it("renderiza estado de sucesso com links de ação e ping visual", () => {
    const html = renderToStaticMarkup(
      <PaymentStatusLayout
        status="success"
        label="Pagamento aprovado"
        title="Sucesso"
        lead="Lead"
        details="Details"
        actionLabel="Ir para login"
        actionHref="https://app.estudo.local/login"
        secondaryLabel="Voltar"
        secondaryHref="https://app.estudo.local/"
      />,
    )

    expect(html).toContain('data-status="success"')
    expect(html).toContain("payment-status-ping")
    expect(html).toContain('data-icon="check"')
    expect(html).toContain('href="https://app.estudo.local/login"')
    expect(html).toContain('href="https://app.estudo.local/"')
    expect(html).toContain("contato@estudo.local")
  })

  it("não renderiza links quando href/label não existem", () => {
    const html = renderToStaticMarkup(
      <PaymentStatusLayout
        status="error"
        label="Erro"
        title="Falha"
        lead="Lead"
        details="Details"
        actionLabel="Sem destino"
      />,
    )

    expect(html).toContain('data-status="error"')
    expect(html).not.toContain("payment-status-ping")
    expect(html).toContain('data-icon="x"')
    expect(html).not.toContain("payment-status-primary")
    expect(html).not.toContain("payment-status-secondary")
  })
})
