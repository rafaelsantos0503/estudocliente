type StatusActionButtonProps = {
  href: string
  className: string
  iconClass: string
  label: string
}

export function StatusActionButton({ href, className, iconClass, label }: StatusActionButtonProps) {
  return (
    <a className={`status-btn ${className}`} href={href}>
      <i className={iconClass}></i> {label}
    </a>
  )
}
