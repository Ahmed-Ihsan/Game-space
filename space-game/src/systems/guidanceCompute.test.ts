import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { computeGuidance } from './guidanceCompute'
import { DOCKING_RANGE } from '../game/planetGameplay'
import { createPlanets } from '../game/planets'
import { createRng } from '../game/rng'

const planet = createPlanets(createRng(7))[0]

function guideAt(heightAboveSurface: number) {
  const ship = planet.position.clone().add(new Vector3(0, planet.radius + heightAboveSurface, 0))
  return computeGuidance(new PerspectiveCamera(), ship, [], [planet], []).planet!
}

describe('planet guidance', () => {
  it('measures distance to the surface, not the core', () => {
    expect(guideAt(50).distance).toBe(50)
  })

  it('offers landing exactly when landing works', () => {
    expect(guideAt(DOCKING_RANGE - 1).canLand).toBe(true)
    expect(guideAt(DOCKING_RANGE + 1).canLand).toBe(false)
  })
})
