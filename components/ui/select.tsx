import * as React from "react"
import { cn } from "@/lib/cn"

type SelectContextValue = {
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  triggerClassName?: string
}

const SelectContext = React.createContext<SelectContextValue | null>(null)

export type SelectProps = Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "value" | "onChange" | "children"
> & {
  value: string
  onValueChange: (value: string) => void
  children: React.ReactNode
}

export function Select({ value, onValueChange, children, className, ...props }: SelectProps) {
  const parsed = parseSelectChildren(children)

  return (
    <SelectContext.Provider
      value={{
        value,
        onValueChange,
        placeholder: parsed.placeholder,
        triggerClassName: parsed.triggerClassName,
      }}
    >
      <div className="w-full">
        <select
          className={cn(
            "w-full rounded-md border border-border bg-[color:var(--ds-surface-2)] px-3 py-2 text-ui text-text shadow-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue disabled:opacity-50",
            parsed.triggerClassName,
            className,
          )}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          {...props}
        >
          {parsed.placeholder ? (
            <option value="" disabled hidden>
              {parsed.placeholder}
            </option>
          ) : null}
          {parsed.items.map((item, index) => (
            <option key={`${item.value}-${index}`} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
    </SelectContext.Provider>
  )
}

type SelectItemData = { value: string; label: string }

function parseSelectChildren(children: React.ReactNode) {
  const items: SelectItemData[] = []
  const seenValues = new Set<string>()
  let placeholder: string | undefined
  let triggerClassName: string | undefined

  const visit = (node: React.ReactNode) => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return
      const element = child as React.ReactElement<any>

      if (element.type === SelectTrigger) {
        const props = element.props as { className?: string; children?: React.ReactNode }
        triggerClassName = props.className
        visit(props.children)
        return
      }

      if (element.type === SelectValue) {
        const props = element.props as { placeholder?: string }
        placeholder = props.placeholder
        return
      }

      if (element.type === SelectContent) {
        const props = element.props as { children?: React.ReactNode }
        visit(props.children)
        return
      }

      if (element.type === SelectItem) {
        const props = element.props as { value: string; children?: React.ReactNode }
        const label = typeof props.children === "string" ? props.children : String(props.children ?? "")
        const value = String(props.value ?? "")
        if (!value || seenValues.has(value)) return
        seenValues.add(value)
        items.push({ value, label })
        return
      }

      visit(element.props?.children)
    })
  }

  visit(children)

  return { items, placeholder, triggerClassName }
}

export function SelectTrigger(_props: React.HTMLAttributes<HTMLDivElement>) {
  return null
}
SelectTrigger.displayName = "SelectTrigger"

export function SelectValue(_props: { placeholder?: string }) {
  return null
}
SelectValue.displayName = "SelectValue"

export function SelectContent(_props: React.HTMLAttributes<HTMLDivElement>) {
  return null
}
SelectContent.displayName = "SelectContent"

export function SelectItem(_props: { value: string; children: React.ReactNode }) {
  return null
}
SelectItem.displayName = "SelectItem"
