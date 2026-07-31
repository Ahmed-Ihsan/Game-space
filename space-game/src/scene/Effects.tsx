import { EffectComposer, Bloom } from '@react-three/postprocessing'

export function Effects() {
  return (
    <EffectComposer>
      <Bloom intensity={0.8} luminanceThreshold={0.6} luminanceSmoothing={0.4} mipmapBlur />
    </EffectComposer>
  )
}
