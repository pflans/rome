import { useEffect, useMemo, useState } from 'react'
import { hexKey, serialize, type BattleReport, type Command, type Hex } from 'sim'
import { createInitialGame } from './content'
import { createStore, useGameState } from './store'
import { MapView } from './render/MapView'
import { Hud } from './ui/Hud'
import { CityPanel } from './ui/CityPanel'
import { ArmyPanel } from './ui/ArmyPanel'
import { cityInfo } from './ui/cityInfo'
import { armyInfo } from './ui/armyInfo'
import { attackDialog, attackPrompt } from './ui/attackDialog'
import { AttackDialog } from './ui/AttackDialog'
import { turnNews } from './ui/news'
import { BattleReportScreen } from './ui/BattleReportScreen'
import { planPreview } from './preview'

export const SAVE_KEY = 'strategy-game.save.v1'

export function App() {
  const [store] = useState(() => createStore(createInitialGame()))
  const state = useGameState(store)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null)
  const [hover, setHover] = useState<Hex | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [assaultTarget, setAssaultTarget] = useState<string | null>(null)
  const [report, setReport] = useState<BattleReport | null>(null)

  const preview = useMemo(
    () => (selectedId && hover ? planPreview(state, selectedId, hover) : null),
    [state, selectedId, hover],
  )

  const cityPanel = selectedCityId ? cityInfo(state, selectedCityId) : null
  const armyPanel = selectedId ? armyInfo(state, selectedId) : null
  const assault = selectedId && assaultTarget ? attackDialog(state, selectedId, assaultTarget) : null
  const modalOpen = assault !== null || report !== null

  const endTurn = () => {
    const before = store.getState()
    store.dispatch({ type: 'endTurn' })
    const news = turnNews(before, store.getState())
    setMessage(news.length > 0 ? news.join(' ') : null)
  }

  const deselect = () => {
    setSelectedId(null)
    setSelectedCityId(null)
    setAssaultTarget(null)
  }

  const onHexClick = (hex: Hex) => {
    if (modalOpen) return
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
    if (result.ok && town && town.factionId !== state.playerFactionId) {
      const prompt = attackPrompt(store.getState(), selectedId, town.id)
      if (prompt.open) setAssaultTarget(town.id)
      else if (prompt.message) setMessage(prompt.message)
    }
  }

  const fight = () => {
    if (!selectedId || !assaultTarget) return
    const result = store.dispatch({ type: 'assault', armyId: selectedId, settlementId: assaultTarget })
    setAssaultTarget(null)
    if (!result.ok) return setMessage(result.error)
    setMessage(null)
    if (result.battle) setReport(result.battle)
    const army = result.state.armies[selectedId]
    if (!army) deselect()
    else setSelectedCityId(result.state.map.settlements.find(s => hexKey(s.hex) === hexKey(army.hex))?.id ?? null)
  }
  const besiege = () => {
    if (!selectedId || !assaultTarget) return
    const result = store.dispatch({ type: 'siege', armyId: selectedId, settlementId: assaultTarget })
    setAssaultTarget(null)
    setMessage(result.ok ? null : result.error)
  }
  const lift = () => {
    if (!assaultTarget) return
    const result = store.dispatch({ type: 'liftSiege', settlementId: assaultTarget })
    setAssaultTarget(null)
    setMessage(result.ok ? null : result.error)
  }
  const withdraw = () => {
    if (!selectedId || !assaultTarget) return
    const result = store.dispatch({ type: 'withdraw', armyId: selectedId, settlementId: assaultTarget })
    setAssaultTarget(null)
    setMessage(result.ok ? null : result.error)
  }

  const recruit = (unitDefId: string) => {
    if (!selectedCityId) return
    const result = store.dispatch({ type: 'recruit', settlementId: selectedCityId, unitDefId })
    setMessage(result.ok ? null : result.error)
  }
  const act = (cmd: Command) => {
    const result = store.dispatch(cmd)
    setMessage(result.ok ? null : result.error)
  }
  const hire = (followerId: string) => {
    if (selectedCityId) act({ type: 'hireFollower', settlementId: selectedCityId, followerId })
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
      if (e.key === 'Escape') {
        if (report) return setReport(null)
        if (assaultTarget) return setAssaultTarget(null)
        deselect()
      }
      if (e.key === 'Enter' && !modalOpen && !(e.target instanceof HTMLButtonElement)) endTurn()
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
        onCancel={() => (assaultTarget ? setAssaultTarget(null) : deselect())}
      />
      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {cityPanel && <CityPanel info={cityPanel} onRecruit={recruit} onHire={hire} />}
        {armyPanel && <ArmyPanel
            info={armyPanel}
            onDisband={disband}
            onForage={() => act({ type: 'forage', armyId: armyPanel.id })}
            onRavage={() => act({ type: 'ravage', armyId: armyPanel.id })}
            onDismiss={index => act({ type: 'dismissFollower', armyId: armyPanel.id, index })}
          />}
      </div>
      <Hud state={state} message={message} onEndTurn={endTurn} onSave={save} onLoad={load} />
      {assault && <AttackDialog info={assault} onAttack={fight} onSiege={besiege} onWithdraw={withdraw} onLift={lift} />}
      {report && <BattleReportScreen report={report} onClose={() => setReport(null)} />}
    </>
  )
}
