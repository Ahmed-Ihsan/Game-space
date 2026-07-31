import { useMemo } from 'react'
import { AdditiveBlending, type Texture } from 'three'
import { dotTexture } from './dotTexture'
import { SUN_POSITION } from './sunConstants'

const SUN_RADIUS = 40
const SUN_COLOR = '#fff4cc'

/**
 * A bright star fixed off in the distance that lights one side of everything in
 * the world. The body is an additive sphere, surrounded by a wide glow sprite so
 * it reads as a bloom from anywhere in the 5x map. A strong directional light
 * cast from the sun's position gives every object a consistent sunlit side.
 */
export function Sun() {
  // Glow sprite texture: reuse the shared soft dot, tinted yellow-white.
  const glowTexture: Texture = useMemo(() => dotTexture(128), [])

  return (
    <>
      {/* Strong key light from the sun's position. No shadows: the world is vast
          and shadow maps would be both expensive and noisy at this scale. */}
      <directionalLight position={SUN_POSITION} intensity={2.4} color={SUN_COLOR} />

      {/* The sun body: a bright additive sphere. depthWrite false so it never
          clips into planets, and toneMapped false so it stays blown-out white. */}
      <mesh position={SUN_POSITION}>
        <sphereGeometry args={[SUN_RADIUS, 32, 16]} />
        <meshBasicMaterial
          color={SUN_COLOR}
          transparent
          opacity={0.95}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </mesh>

      {/* Inner halo: tight glow hugging the sphere. */}
      <sprite position={SUN_POSITION} scale={[SUN_RADIUS * 4, SUN_RADIUS * 4, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={SUN_COLOR}
          transparent
          opacity={0.6}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>

      {/* Outer halo: wide diffuse bloom so the sun is visible from across the
          5x map (WORLD_RADIUS = 1400). Large enough to read as a glare at range. */}
      <sprite position={SUN_POSITION} scale={[SUN_RADIUS * 12, SUN_RADIUS * 12, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={SUN_COLOR}
          transparent
          opacity={0.25}
          blending={AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
    </>
  )
}
