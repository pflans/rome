import { useEffect, useMemo, useState } from 'react'
import { hexKey, serialize, type Hex } from 'sim'
import { createInitialGame } from './content'
import { createStore, useGameState } from './store'
import { MapView } from './render/MapView'
import { Hud } from './ui/Hud'
import { CityPanel } from './ui/CityPanel'
import { ArmyPanel } from './ui/ArmyPanel'
import { cityInfo } from './ui/cityInfo'
import { armyInfo } from './ui/armyInfo'
import { planPreview } from './preview'

export const SAVE_KEY = 'strategy-game.save.v1'

export function App() {
  const [store] = useState(() => createStore(createInitialGame()))
  const state = useGameState(store)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null)
  const [hover, setHover] = useState<Hex | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const preview = useMemo(
    () => (selectedId && hover ? planPreview(state, selectedId, hover) : null),
    [state, selectedId, hover],
  )

  const cityPanel = selectedCityId ? cityInfo(state, selectedCityId) : null
  const armyPanel = selectedId ? armyInfo(state, selectedId) : null

  const endTurn = () => {
    store.dispatch({ type: 'endTurn' })
    setMessage(null)
  }

  const deselect = () => {
    setSelectedId(null)
    setSelectedCityId(null)
  }

  const onHexClick = (hex: Hex) => {
    const k = hexKey(hex)
    const own = Object.values(state.armies).find(a => a.factionId === state.playerFactionId && hexKey(a.hex) === k)
    const town = state.map.settlements.find(s => hexKey(s.hex) === k)
    if (own) {
      setSelectedId(own.id)
      setSelectedCityId(town?.id ?? null)
      setMessage(null)
      return
    }
    if (!selectedId) {
      if (!town) return
      if (cityInfo(state, town.id)) {
        setSelectedCityId(town.id)
        setMessage(null)
      } else {
        setSelectedCityId(null)
        setMessage('Out of sight')
      }
      return
    }
    const result = store.dispatch({ type: 'moveArmy', armyId: selectedId, to: hex })
    setMessage(result.ok ? null : result.error)
  }

  const recruit = (unitDefId: string) => {
    if (!selectedCityId) return
    const result = store.dispatch({ type: 'recruit', settlementId: selectedCityId, unitDefId })
    setMessage(result.ok ? null : result.error)
  }
  const disband = () => {
    if (!selectedId) return
    store.dispatch({ type: 'disband', armyId: selectedId })
    deselect()
    setMessage(null)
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
    deselect()
    setMessage('Game loaded')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') deselect()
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
        onCancel={deselect}
      />
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {cityPanel && <CityPanel info={cityPanel} onRecruit={recruit} />}
        {armyPanel && <ArmyPanel info={armyPanel} onDisband={disband} />}
      </div>
      <Hud state={state} message={message} onEndTurn={endTurn} onSave={save} onLoad={load} />
    </>
  )
}
