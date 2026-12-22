import type { ReactNode } from 'react'
import type { StructureType } from '../game/base'

/** Small line icons on a 24-unit grid. Decorative: the text beside them speaks. */
function Icon({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const ShipIcon = () => <Icon fill><path d="M12 2l3 9 7 5v3l-7-2-1 3h-4l-1-3-7 2v-3l7-5z" /></Icon>
export const PauseIcon = () => <Icon><path d="M8 5v14M16 5v14" /></Icon>
export const CloseIcon = () => <Icon><path d="M6 6l12 12M18 6L6 18" /></Icon>
export const BackIcon = () => <Icon><path d="M14 5l-7 7 7 7" /></Icon>
export const LockIcon = () => <Icon><rect x="5" y="11" width="14" height="9" rx="1" /><path d="M8 11V8a4 4 0 018 0v3" /></Icon>
export const ShieldIcon = () => <Icon><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /></Icon>

const STRUCTURE_PATHS: Record<StructureType, ReactNode> = {
  command: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><circle cx="12" cy="12" r="2.5" /></>,
  turret: <><path d="M4 20h16M7 20v-5h8v5M11 15V9M11 9l9-4" /></>,
  shield: <path d="M3 19h18M5 19a7 7 0 0114 0M12 8V4M6 10L3 7M18 10l3-3" />,
  barracks: <path d="M3 20V11l9-6 9 6v9zM9 20v-6h6v6" />,
  reactor: <path d="M13 2L5 14h6l-1 8 8-12h-6z" />,
  hangar: <path d="M3 20v-6a9 9 0 0118 0v6zM8 20v-6h8v6" />,
  radar: <path d="M5 4a11 11 0 0015 15zM12 12l5-5M9 20h6" />,
  storage: <path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8" />,
}

export function StructureIcon({ type }: { type: StructureType }) {
  return <Icon>{STRUCTURE_PATHS[type]}</Icon>
}
