import { Fragment } from "react"
import { SectionHead } from "@/components/shared/SectionHead"
import { Carousel } from "./Carousel"
import { PhotoCard } from "./PhotoCard"

const slides = [
  [
    {
      src: "https://blog.blackbook.com.br/wp-content/uploads/2023/05/a-importancia-dos-enfermeiros-na-equipe-multiprofissional-de-saude-e1683744340666-2048x1365.jpg",
      alt: "Profissionais da saúde",
      caption: "Saúde & Enfermagem",
    },
    {
      src: "https://silveira.cnt.br/wp-content/uploads/2021/07/Preciso-de-um-administrador-para-a-minha-empresa-1080x675.jpg",
      alt: "Área administrativa",
      caption: "Administrativo",
    },
    {
      src: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1200&q=70",
      alt: "Área financeira",
      caption: "Finanças & Gestão",
    },
  ],
  [
    {
      src: "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?auto=format&fit=crop&w=1200&q=70",
      alt: "Área de tecnologia",
      caption: "Tecnologia & Dados",
    },
    {
      src: "https://dhg1h5j42swfq.cloudfront.net/2019/04/24133632/800x449xo-que-faz-agente-da-policia-federal.jpg.pagespeed.ic_.RVT5ZLxoK3.jpg",
      alt: "Policial brasileiro",
      caption: "Segurança Pública",
    },
    {
      src: "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1200&q=70",
      alt: "Professor em sala de aula",
      caption: "Educação",
    },
  ],
  [
    {
      src: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTfbQNT5MA3E8I54yg_PzTwYwNUbar6ObCCcQ&s",
      alt: "Marinha",
      caption: "Marinha",
    },
    {
      src: "https://blog.lojakallucci.com.br/wp-content/uploads/2024/06/Dia-do-Soldado-brasileiro.jpg",
      alt: "Exército",
      caption: "Exército",
    },
    {
      src: "https://iopem.com.br/wp-content/webp-express/webp-images/uploads/2023/06/45475237952_1c107d5dca_o.jpg.webp",
      alt: "Aeronáutica",
      caption: "Aeronáutica",
    },
  ],
]

export function CareersCarouselSection() {
  return (
    <section className="landing-section">
      <SectionHead
        title="Carreiras em destaque"
        description="Inspire-se com as áreas mais buscadas nos concursos públicos."
      />
      <Carousel
        id="professions"
        slides={slides.map((slide, index) => (
          <Fragment key={`profession-slide-${index}`}>
            {slide.map((card) => (
              <PhotoCard key={card.caption} {...card} />
            ))}
          </Fragment>
        ))}
      />
    </section>
  )
}
