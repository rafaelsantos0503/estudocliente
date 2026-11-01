import type { MouseEvent } from "react"
import Link from "next/link"

type NavItemProps = {
  href: string
  iconClass: string
  label: string
  isActive?: boolean
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}

export function NavItem({ href, iconClass, label, isActive = false, onClick }: NavItemProps) {
  return (
    <li className="nav-item">
      <Link
        href={href}
        prefetch={false}
        className={`nav-link${isActive ? " active" : ""}`}
        onClick={onClick}
      >
        <i className={iconClass}></i>
        <span>{label}</span>
      </Link>
    </li>
  )
}
