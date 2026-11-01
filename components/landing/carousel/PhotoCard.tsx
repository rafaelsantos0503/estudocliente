type PhotoCardProps = {
  src: string
  alt: string
  caption: string
}

export function PhotoCard({ src, alt, caption }: PhotoCardProps) {
  return (
    <figure className="photo-card">
      <img src={src} alt={alt} />
      <figcaption>{caption}</figcaption>
    </figure>
  )
}
