type StatusPillProps = {
  className: string
  iconClass: string
  text: string
}

export function StatusPill({ className, iconClass, text }: StatusPillProps) {
  return (
    <div className={className}>
      <i className={iconClass}></i>
      <span>{text}</span>
    </div>
  )
}
