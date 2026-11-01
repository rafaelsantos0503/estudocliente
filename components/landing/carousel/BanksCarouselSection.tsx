import { Fragment } from "react"
import { SectionHead } from "@/components/shared/SectionHead"
import { Carousel } from "./Carousel"
import { LogoCard } from "./LogoCard"

const slides = [
  [
    {
      src: "https://logodownload.org/wp-content/uploads/2016/09/fgv-logo-0.png",
      alt: "FGV",
      label: "Fundação Getulio Vargas",
    },
    {
      src: "https://dhg1h5j42swfq.cloudfront.net/2022/09/07164007/cebraspe-1.jpg",
      alt: "Cebraspe",
      label: "Cebraspe",
    },
    {
      src: "https://www.fcc.org.br/wp-content/uploads/2020/05/fcc.jpg",
      alt: "Fundação Carlos Chagas",
      label: "Fundação Carlos Chagas",
    },
  ],
  [
    {
      src: "https://estuda.com/wp-content/uploads/2025/02/Vunesp.jpg",
      alt: "Vunesp",
      label: "Vunesp",
    },
    {
      src: "https://cdn.direcaoconcursos.com.br/uploads/2022/11/cesgranrio.png",
      alt: "Cesgranrio",
      label: "Cesgranrio",
    },
    {
      src: "https://www.aprovaconcursos.com.br/noticias/wp-content/uploads/2020/06/concursos-banca-ibfc.jpg",
      alt: "Instituto IBFC",
      label: "Instituto IBFC",
    },
  ],
  [
    {
      src: "https://www.aocp.com.br/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Flogo.31000c0a.png&w=640&q=75",
      alt: "Instituto AOCP",
      label: "Instituto AOCP",
    },
    {
      src: "https://www.diariooficialdf.com.br/wp-content/uploads/2025/08/Design-sem-nome-12.jpg",
      alt: "Instituto Quadrix",
      label: "Instituto Quadrix",
    },
    {
      src: "https://www.itaipuparquetec.org.br/wp-content/uploads/2022/05/Instituto-Consulplan.png",
      alt: "Consulplan",
      label: "Consulplan",
    },
  ],
  [
    {
      src: "https://scontent-gig4-1.xx.fbcdn.net/v/t39.30808-6/327322105_545186047569224_6878415474339396475_n.png?_nc_cat=107&ccb=1-7&_nc_sid=6ee11a&_nc_ohc=KoWLtaW5T9AQ7kNvwG15KDy&_nc_oc=AdnSZ2qfQQIClyDTb8xKxdm7f6okVNXgSgISvQxzPtxUGYcuv543Fn49DRxmFq-5uHI&_nc_zt=23&_nc_ht=scontent-gig4-1.xx&_nc_gid=BtcUMubFtuaavk7-BgRFlQ&oh=00_Afqyhplo0XGT0P6cx8cCxeKY5_-uB4iI7mBwnAqsJvctQg&oe=69635C74",
      alt: "Iades",
      label: "Iades",
    },
    {
      src: "https://capacitacaoead.fundatec.org.br/imagemsite/23/LOGO-FUNDATEC-AMARELO.png",
      alt: "Fundatec",
      label: "Fundatec",
    },
    {
      src: "https://ippur.ufrj.br/wp-content/uploads/2025/08/Logo-UFRJ.png",
      alt: "UFRJ",
      label: "UFRJ",
    },
  ],
  [
    {
      src: "https://blogexameoab.com.br/wp-content/uploads/2024/08/CNU.webp",
      alt: "CNU",
      label: "CNU",
    },
    {
      src: "https://www.indepac.org.br/public_html/img/logo.png",
      alt: "Indepac",
      label: "Indepac",
    },
    {
      src: "https://www.uerj.br/wp-content/uploads/2018/02/logomarca-uerj.png",
      alt: "UERJ",
      label: "UERJ",
    },
  ],
]

export function BanksCarouselSection() {
  return (
    <section className="landing-section">
      <SectionHead
        title="Bancas mais relevantes"
        description="Acompanhe editais das principais organizadoras do Brasil."
      />
      <Carousel
        id="banks"
        className="logos"
        slides={slides.map((slide, index) => (
          <Fragment key={`bank-slide-${index}`}>
            {slide.map((card) => (
              <LogoCard key={card.label} {...card} />
            ))}
          </Fragment>
        ))}
      />
    </section>
  )
}
