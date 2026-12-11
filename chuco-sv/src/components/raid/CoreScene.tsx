import { useEffect, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Color, type Mesh, type MeshBasicMaterial } from 'three'

const calm = new Color('#ff2bd6')
const rage = new Color('#ff3b3b')

function Core({ hit, hpPct }: { hit: number; hpPct: number }) {
  const outer = useRef<Mesh>(null)
  const inner = useRef<Mesh>(null)
  useEffect(() => {
    outer.current?.scale.setScalar(1.25)
  }, [hit])
  useFrame((_, d) => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const speed = 0.6 + (1 - hpPct) * 2.5
    o.rotation.y += d * speed
    o.rotation.x += d * speed * 0.4
    i.rotation.y -= d * speed * 1.5
    o.scale.setScalar(o.scale.x + (1 - o.scale.x) * 0.15)
    ;(o.material as MeshBasicMaterial).color.copy(calm).lerp(rage, 1 - hpPct)
  })
  return (
    <>
      <mesh ref={outer}>
        <octahedronGeometry args={[1.4, 0]} />
        <meshBasicMaterial wireframe color="#ff2bd6" />
      </mesh>
      <mesh ref={inner} scale={0.55}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial wireframe color="#22e5ff" />
      </mesh>
    </>
  )
}

export default function CoreScene({ hit, hpPct }: { hit: number; hpPct: number }) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 4.2] }} gl={{ antialias: false, powerPreference: 'low-power' }}>
      <Core hit={hit} hpPct={hpPct} />
    </Canvas>
  )
}
