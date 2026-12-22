/** The things said aboard. */
export type PrankKind = 'gravity' | 'disco' | 'ducks' | 'heads'

export interface Prank {
  kind: PrankKind
  /** Seconds it lasts. */
  time: number
  text: string
}

/** What the button does, in order. */
export const PRANKS: readonly Prank[] = [
  { kind: 'gravity', time: 16, text: 'You switched off the gravity. That is what the label was for.' },
  { kind: 'disco', time: 20, text: 'Party mode. Nobody remembers installing this.' },
  { kind: 'ducks', time: 22, text: 'Emergency ducks released. Somewhere, a form needs signing.' },
  { kind: 'heads', time: 18, text: 'Cabin pressure is fine. Heads are not.' },
]

/** By crew member id. */
export const SMALL_TALK: Record<string, readonly string[]> = {
  'pilot-1': [
    'I have parked next to a black hole before. Getting a ticket there takes nine hundred years.',
    'Left is that way. I check every morning.',
    'Everyone asks if we are there yet. We are in space. We are always there.',
    'The simulator is harder than the real thing. The real thing lets you say sorry.',
  ],
  'engineer-1': [
    'The reactor hums in B flat. If it ever hums in C, run.',
    'I fixed the coffee machine. It is now also a small engine.',
    'That red button? My job is to stop people pressing it. My job is not going well.',
    'I have spare parts for everything except the part that breaks.',
  ],
  'medic-1': [
    'You look healthy. I say that to everyone, it saves time.',
    'The cat has the best blood pressure on this ship.',
    'Laughter is the best medicine. We also ran out of the other medicine.',
    'Do not eat anything the vending machine calls "probably".',
  ],
  'gunner-1': [
    'I never miss. Sometimes the target is in the wrong place.',
    'Shoot the drones. The ducks have families.',
    'I named my laser Gerald. Gerald is sensitive about it.',
    'Hold your breath when you aim. Then remember to stop.',
  ],
  'quartermaster-1': [
    'We have four hundred rubber ducks in stock and no record of who ordered them.',
    'In low gravity I am two metres ten. In spirit, always.',
    'I counted the crates. Then the cat sat on one, so now it is hers.',
    'Three points from behind the line. I do not make the rules. I do, actually.',
  ],
}

export const SNACKS: readonly string[] = [
  'You get soup. It is square.',
  'You get a sandwich labelled "probably cheese".',
  'You get another, smaller vending machine.',
  'You get a banana. It was a banana when it went in, too. Impressive.',
  'You get your money back, and an apology.',
  'You get ice cream. In space it is just called cream.',
  'You get a cookie. The fortune inside says "stop pressing the red button".',
  'You get cat food. The cat is already here.',
]

export const CAT_NAME = 'Admiral Tuna'

export const CAT_LINES: readonly string[] = [
  'Admiral Tuna allows it.',
  'Admiral Tuna purrs in the key of the reactor.',
  'Admiral Tuna outranks you, and knows it.',
  'Admiral Tuna has chosen your chair.',
]
