import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

export function Section({ title, children }: { title: ReactNode, children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return <section className="fold">
    <h3><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span><span className="fold-prefix">Toggle </span>{title}</span><ChevronDown />
    </button></h3>
    <div hidden={!open}>{children}</div>
  </section>
}
