type CarouselDotsProps = {
  count: number
  activeIndex: number
  onSelect: (index: number) => void
}

export function CarouselDots({ count, activeIndex, onSelect }: CarouselDotsProps) {
  return (
    <div className="carousel-dots">
      {Array.from({ length: count }).map((_, index) => (
        <button
          key={`dot-${index}`}
          className={`carousel-dot${activeIndex === index ? " active" : ""}`}
          type="button"
          aria-label={`Slide ${index + 1}`}
          onClick={() => onSelect(index)}
        ></button>
      ))}
    </div>
  )
}
