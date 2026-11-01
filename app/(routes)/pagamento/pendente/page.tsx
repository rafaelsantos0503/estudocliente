import { PaymentStatusLayout } from "../_components/PaymentStatusLayout"

export default function PagamentoPendentePage() {
  return (
    <PaymentStatusLayout
      status="pending"
      label="Pagamento pendente"
      title="Seu pagamento esta em analise."
      lead="Assim que o Mercado Pago confirmar, liberamos o acesso automaticamente."
      details="Se voce precisar de ajuda imediata, fale com nosso time de suporte e enviamos a atualizacao."
    />
  )
}
