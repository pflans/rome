import { useState } from 'react'
import { createInitialGame } from './content'
import { createStore, useGameState } from './store'
import { MapView } from './render/MapView'

export function App() {
  const [store] = useState(() => createStore(createInitialGame()))
  const state = useGameState(store)
  return <MapView state={state} selectedArmyId={null} pathPreview={null} />
}
