import { PaymentStatusLayout } from "../_components/PaymentStatusLayout"

export default function PagamentoSucessoPage() {
  return (
    <PaymentStatusLayout
      status="success"
      label="Pagamento aprovado"
      title="Parabens, seu pagamento foi confirmado."
      lead="Voce ja tem acesso imediato ao Estudo. Aproveite todos os recursos para acelerar sua aprovacao."
      details="Se precisar de ajuda para acessar sua conta ou atualizar seus dados, nosso time responde rapido."
      actionLabel="Ir para o login"
      actionHref="https://app.estudo.local/login"
      secondaryLabel="Voltar para a pagina inicial"
      secondaryHref="https://app.estudo.local/"
    />
  )
}
