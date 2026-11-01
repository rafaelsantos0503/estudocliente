import Link from "next/link"
import { ArrowRight, Check, Clock, Mail, X, type LucideIcon } from "lucide-react"

type PaymentStatus = "success" | "error" | "pending"

type PaymentStatusLayoutProps = {
  status: PaymentStatus
  label: string
  title: string
  lead: string
  details: string
  actionLabel?: string
  actionHref?: string
  secondaryLabel?: string
  secondaryHref?: string
}

const STATUS_ICONS: Record<PaymentStatus, LucideIcon> = {
  success: Check,
  error: X,
  pending: Clock,
}

export function PaymentStatusLayout({
  status,
  label,
  title,
  lead,
  details,
  actionLabel,
  actionHref,
  secondaryLabel,
  secondaryHref,
}: PaymentStatusLayoutProps) {
  const StatusIcon = STATUS_ICONS[status]

  return (
    <main className="payment-status-page" data-status={status}>
      <section className="payment-status-card">
        <div className="payment-status-icon-wrap">
          {status === "success" ? <span className="payment-status-ping" aria-hidden="true" /> : null}
          <div className="payment-status-icon" aria-hidden="true">
            <StatusIcon className="payment-status-icon-svg" strokeWidth={2.5} />
          </div>
        </div>

        <div className="payment-status-content">
          <span className="payment-status-label">{label}</span>
          <h1 className="payment-status-title">{title}</h1>
          <p className="payment-status-lead">{lead}</p>
          <p className="payment-status-details">{details}</p>
        </div>

        <div className="payment-status-actions">
          {actionLabel && actionHref ? (
            <Link className="payment-status-primary" href={actionHref}>
              {actionLabel}
              <ArrowRight className="payment-status-action-icon" />
            </Link>
          ) : null}
          {secondaryLabel && secondaryHref ? (
            <Link className="payment-status-secondary" href={secondaryHref}>
              {secondaryLabel}
            </Link>
          ) : null}
        </div>

        <div className="payment-status-support">
          <Mail className="payment-status-support-icon" />
          <span>contato@estudo.local</span>
        </div>
      </section>
    </main>
  )
}
