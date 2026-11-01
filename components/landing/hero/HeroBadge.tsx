type HeroBadgeProps = {
  iconClass: string
  text: string
}

export function HeroBadge({ iconClass, text }: HeroBadgeProps) {
  return (
    <div className="hero-badge">
      <i className={iconClass}></i> {text}
    </div>
  )
}
