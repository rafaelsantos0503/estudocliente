"use client"

import type { CSSProperties, ReactNode } from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import { CarouselControls } from "./CarouselControls"
import { CarouselSlide } from "./CarouselSlide"
import { CarouselTrack } from "./CarouselTrack"

type CarouselProps = {
  id: string
  slides: ReactNode[]
  className?: string
}

export function Carousel({ id, slides, className }: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [isScrollMode, setIsScrollMode] = useState(false)

  const slideCount = slides.length

  const trackStyle = useMemo(() => {
    if (isScrollMode) {
      return { transform: "none", transition: "none" } as CSSProperties
    }
    return { transform: `translateX(-${activeIndex * 100}%)` } as CSSProperties
  }, [activeIndex, isScrollMode])

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)")
    const handleChange = () => {
      setIsScrollMode(media.matches)
      if (!media.matches && trackRef.current) {
        trackRef.current.scrollLeft = 0
      }
    }
    handleChange()
    media.addEventListener("change", handleChange)
    return () => media.removeEventListener("change", handleChange)
  }, [])

  useEffect(() => {
    if (!isScrollMode || !trackRef.current) return
    const track = trackRef.current
    const handleScroll = () => {
      const width = track.clientWidth || 1
      const index = Math.round(track.scrollLeft / width)
      setActiveIndex(Math.min(Math.max(index, 0), slideCount - 1))
    }
    track.addEventListener("scroll", handleScroll, { passive: true })
    return () => track.removeEventListener("scroll", handleScroll)
  }, [isScrollMode, slideCount])

  const goTo = (index: number) => {
    if (!slideCount) return
    const nextIndex = (index + slideCount) % slideCount
    setActiveIndex(nextIndex)
    if (isScrollMode && trackRef.current) {
      trackRef.current.scrollTo({ left: trackRef.current.clientWidth * nextIndex, behavior: "smooth" })
    }
  }

  const handlePrev = () => goTo(activeIndex - 1)
  const handleNext = () => goTo(activeIndex + 1)

  return (
    <div className={`carousel${className ? ` ${className}` : ""}`} data-carousel={id}>
      <CarouselTrack ref={trackRef} style={trackStyle}>
        {slides.map((slide, index) => (
          <CarouselSlide key={`${id}-slide-${index}`}>{slide}</CarouselSlide>
        ))}
      </CarouselTrack>
      {slideCount > 1 ? (
        <CarouselControls
          count={slideCount}
          activeIndex={activeIndex}
          onPrev={handlePrev}
          onNext={handleNext}
          onSelect={goTo}
        />
      ) : null}
    </div>
  )
}
