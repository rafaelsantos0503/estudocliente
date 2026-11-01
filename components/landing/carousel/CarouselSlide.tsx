import type { ReactNode } from "react"

type CarouselSlideProps = {
  children: ReactNode
}

export function CarouselSlide({ children }: CarouselSlideProps) {
  return <div className="carousel-slide">{children}</div>
}
