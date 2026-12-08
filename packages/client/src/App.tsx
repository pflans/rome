import { useEffect, useMemo, useState } from 'react'
import { hexKey, serialize, type Hex } from 'sim'
import { createInitialGame } from './content'
import { createStore, useGameState } from './store'
import { MapView } from './render/MapView'
import { Hud } from './ui/Hud'
import { planPreview } from './preview'

export const SAVE_KEY = 'strategy-game.save.v1'

export function App() {
  const [store] = useState(() => createStore(createInitialGame()))
  const state = useGameState(store)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hover, setHover] = useState<Hex | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const selectedArmy = selectedId ? state.armies[selectedId] ?? null : null
  const preview = useMemo(
    () => (selectedId && hover ? planPreview(state, selectedId, hover) : null),
    [state, selectedId, hover],
  )

  const endTurn = () => {
    store.dispatch({ type: 'endTurn' })
    setMessage(null)
  }

  const onHexClick = (hex: Hex) => {
    const k = hexKey(hex)
    const own = Object.values(state.armies).find(a => a.factionId === state.playerFactionId && hexKey(a.hex) === k)
    if (own) {
      setSelectedId(own.id)
      setMessage(null)
      return
    }
    if (!selectedId) return
    const result = store.dispatch({ type: 'moveArmy', armyId: selectedId, to: hex })
    setMessage(result.ok ? null : result.error)
  }

  const save = () => {
    localStorage.setItem(SAVE_KEY, serialize(store.getState()))
    setMessage('Game saved')
  }
  const load = () => {
    const text = localStorage.getItem(SAVE_KEY)
    if (text === null) return setMessage('No saved game')
    const r = store.loadFromText(text)
    if (!r.ok) return setMessage("That save couldn't be loaded")
    setSelectedId(null)
    setMessage('Game loaded')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null)
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) endTurn()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      <MapView
        state={state}
        selectedArmyId={selectedId}
        pathPreview={preview}
        onHexClick={onHexClick}
        onHexHover={setHover}
        onCancel={() => setSelectedId(null)}
      />
      <Hud state={state} selectedArmy={selectedArmy} message={message} onEndTurn={endTurn} onSave={save} onLoad={load} />
    </>
  )
}
