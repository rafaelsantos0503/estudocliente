type LogoCardProps = {
  src: string
  alt: string
  label: string
}

export function LogoCard({ src, alt, label }: LogoCardProps) {
  return (
    <div className="logo-card">
      <img className="logo-img" src={src} alt={alt} loading="lazy" />
      <span>{label}</span>
    </div>
  )
}
