import type { FormEventHandler, ReactNode, Ref } from "react"

export type LoginAlertState = {
  message: ReactNode | null
  type: "error" | "success" | null
}

export type LoginErrors = {
  email?: string
  password?: string
}

export type LoginPanelProps = {
  alert: LoginAlertState
  isSubmitting: boolean
  loginErrors: LoginErrors
  onLoginSubmit: FormEventHandler<HTMLFormElement>
  dropdownRef?: Ref<HTMLDivElement>
}
