/** What the ship's windows show. */
export type ViewId = 'here' | 'tour' | 'blackhole' | 'nursery' | 'aurora'

export interface View {
  id: ViewId
  name: string
  /** Said once when the view opens. */
  caption: string
}

export const VIEWS: readonly View[] = [
  { id: 'here', name: 'Outside now', caption: 'This is really out there, exactly where you left the ship.' },
  { id: 'tour', name: 'Grand tour', caption: 'A slow flight past every planet in this system.' },
  { id: 'blackhole', name: 'Black hole', caption: 'The light on top is from behind it. Gravity bends it over.' },
  { id: 'nursery', name: 'Star nursery', caption: 'Each of those bright knots is a sun being born.' },
  { id: 'aurora', name: 'Aurora', caption: 'Low orbit at night. Look down through the glass floor.' },
]
