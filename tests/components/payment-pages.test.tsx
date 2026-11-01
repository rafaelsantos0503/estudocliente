import React from "react"
import PaymentLayout from "@/app/(routes)/pagamento/layout"
import PagamentoErroPage from "@/app/(routes)/pagamento/erro/page"
import PagamentoPendentePage from "@/app/(routes)/pagamento/pendente/page"
import PagamentoSucessoPage from "@/app/(routes)/pagamento/sucesso/page"

describe("pagamento pages", () => {
  it("layout de pagamento retorna os filhos recebidos", () => {
    const child = <section data-testid="child">conteudo</section>
    const rendered = PaymentLayout({ children: child })

    expect(rendered).toBe(child)
  })

  it("página de sucesso envia props corretas para o status layout", () => {
    const element = PagamentoSucessoPage()
    expect(element.props.status).toBe("success")
    expect(element.props.label).toBe("Pagamento aprovado")
    expect(element.props.actionHref).toBe("https://app.estudo.local/login")
    expect(element.props.secondaryHref).toBe("https://app.estudo.local/")
  })

  it("página de erro envia props corretas para o status layout", () => {
    const element = PagamentoErroPage()
    expect(element.props.status).toBe("error")
    expect(element.props.label).toBe("Pagamento nao concluido")
    expect(element.props.actionHref).toBeUndefined()
    expect(element.props.secondaryHref).toBeUndefined()
  })

  it("página pendente envia props corretas para o status layout", () => {
    const element = PagamentoPendentePage()
    expect(element.props.status).toBe("pending")
    expect(element.props.label).toBe("Pagamento pendente")
    expect(element.props.actionHref).toBeUndefined()
    expect(element.props.secondaryHref).toBeUndefined()
  })
})
