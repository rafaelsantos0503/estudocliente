import type { CSSProperties, ReactNode } from "react"
import { forwardRef } from "react"

type CarouselTrackProps = {
  children: ReactNode
  style?: CSSProperties
  onScroll?: () => void
}

export const CarouselTrack = forwardRef<HTMLDivElement, CarouselTrackProps>(
  ({ children, style, onScroll }, ref) => {
    return (
      <div className="carousel-track" ref={ref} style={style} onScroll={onScroll}>
        {children}
      </div>
    )
  }
)

CarouselTrack.displayName = "CarouselTrack"
