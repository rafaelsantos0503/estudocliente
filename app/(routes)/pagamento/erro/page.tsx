import { PaymentStatusLayout } from "../_components/PaymentStatusLayout"

export default function PagamentoErroPage() {
  return (
    <PaymentStatusLayout
      status="error"
      label="Pagamento nao concluido"
      title="Houve um problema ao processar o pagamento."
      lead="Nao se preocupe, nenhum valor foi cobrado. Voce pode tentar novamente quando quiser."
      details="Se o erro persistir, envie um email com o horario da tentativa para agilizar o suporte."
    />
  )
}
