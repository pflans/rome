import { useEffect, useRef } from 'react'
import { Application, Container } from 'pixi.js'
import { hexToPixel, type GameState, type Hex } from 'sim'
import { drawMap, mapPixelBounds } from './layers'

export const HEX_SIZE = 24
const MIN_ZOOM = 0.5
const MAX_ZOOM = 3

interface Props {
  state: GameState
  selectedArmyId: string | null
  pathPreview: Hex[] | null
}

interface Scene {
  app: Application
  world: Container
}

export function MapView({ state, selectedArmyId, pathPreview }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<Scene | null>(null)
  const latest = useRef({ state, selectedArmyId, pathPreview })
  latest.current = { state, selectedArmyId, pathPreview }

  // Create the Pixi app once; pan and zoom live here.
  useEffect(() => {
    const host = hostRef.current!
    const app = new Application()
    const world = new Container()
    let cancelled = false
    let cleanup = () => {}

    app.init({ resizeTo: host, background: 0xbcd0cf, antialias: true, autoDensity: true, resolution: window.devicePixelRatio }).then(() => {
      if (cancelled) {
        app.destroy(true, { children: true })
        return
      }
      host.appendChild(app.canvas)
      app.stage.addChild(world)
      sceneRef.current = { app, world }

      const bounds = mapPixelBounds(latest.current.state.map, HEX_SIZE)
      const clamp = () => {
        const s = world.scale.x
        const { width, height } = app.screen
        const w = (bounds.maxX - bounds.minX) * s
        const h = (bounds.maxY - bounds.minY) * s
        // Map larger than the view: keep edges inside. Smaller: center it.
        world.x = w > width ? Math.min(-bounds.minX * s, Math.max(width - bounds.maxX * s, world.x)) : (width - w) / 2 - bounds.minX * s
        world.y = h > height ? Math.min(-bounds.minY * s, Math.max(height - bounds.maxY * s, world.y)) : (height - h) / 2 - bounds.minY * s
      }

      // Start centered on the player's first army.
      const own = Object.values(latest.current.state.armies).find(a => a.factionId === latest.current.state.playerFactionId)
      world.scale.set(1.5)
      if (own) {
        const p = hexToPixel(own.hex, HEX_SIZE)
        world.position.set(app.screen.width / 2 - p.x * 1.5, app.screen.height / 2 - p.y * 1.5)
      }
      clamp()
      redraw()

      let drag: { x: number; y: number; wx: number; wy: number } | null = null
      const canvas = app.canvas
      const onDown = (e: PointerEvent) => {
        if (e.button !== 0) return
        drag = { x: e.clientX, y: e.clientY, wx: world.x, wy: world.y }
        canvas.setPointerCapture(e.pointerId)
      }
      const onMove = (e: PointerEvent) => {
        if (!drag) return
        world.position.set(drag.wx + e.clientX - drag.x, drag.wy + e.clientY - drag.y)
        clamp()
      }
      const onUp = () => { drag = null }
      const onWheel = (e: WheelEvent) => {
        e.preventDefault()
        const rect = canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        const old = world.scale.x
        const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, old * Math.exp(-e.deltaY * 0.0015)))
        // Keep the point under the cursor fixed.
        world.x = mx - ((mx - world.x) / old) * next
        world.y = my - ((my - world.y) / old) * next
        world.scale.set(next)
        clamp()
      }
      const onResize = () => clamp()
      canvas.addEventListener('pointerdown', onDown)
      canvas.addEventListener('pointermove', onMove)
      canvas.addEventListener('pointerup', onUp)
      canvas.addEventListener('wheel', onWheel, { passive: false })
      app.renderer.on('resize', onResize)
      cleanup = () => {
        canvas.removeEventListener('pointerdown', onDown)
        canvas.removeEventListener('pointermove', onMove)
        canvas.removeEventListener('pointerup', onUp)
        canvas.removeEventListener('wheel', onWheel)
        app.renderer.off('resize', onResize)
      }
    })

    function redraw() {
      const { state, selectedArmyId, pathPreview } = latest.current
      drawMap(world, state, { hexSize: HEX_SIZE, selectedArmyId, pathPreview })
    }

    return () => {
      cancelled = true
      if (sceneRef.current) {
        cleanup()
        sceneRef.current = null
        app.destroy(true, { children: true })
      }
    }
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (scene) drawMap(scene.world, state, { hexSize: HEX_SIZE, selectedArmyId, pathPreview })
  }, [state, selectedArmyId, pathPreview])

  return <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
}
