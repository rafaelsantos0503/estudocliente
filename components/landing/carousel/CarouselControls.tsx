import { CarouselDots } from "./CarouselDots"

type CarouselControlsProps = {
  count: number
  activeIndex: number
  onPrev: () => void
  onNext: () => void
  onSelect: (index: number) => void
}

export function CarouselControls({
  count,
  activeIndex,
  onPrev,
  onNext,
  onSelect,
}: CarouselControlsProps) {
  return (
    <div className="carousel-controls">
      <button
        className="icon-btn carousel-btn"
        data-carousel-prev
        type="button"
        aria-label="Slide anterior"
        onClick={onPrev}
      >
        <i className="fas fa-chevron-left"></i>
      </button>
      <CarouselDots count={count} activeIndex={activeIndex} onSelect={onSelect} />
      <button
        className="icon-btn carousel-btn"
        data-carousel-next
        type="button"
        aria-label="Próximo slide"
        onClick={onNext}
      >
        <i className="fas fa-chevron-right"></i>
      </button>
    </div>
  )
}
