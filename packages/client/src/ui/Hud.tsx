import type { GameState } from 'sim'
import { supplyWarnings, treasuryLine } from './format'

interface Props {
  state: GameState
  message: string | null
  onEndTurn(): void
  onSave(): void
  onLoad(): void
}

export function seasonLabel(state: GameState): string {
  const season = state.season[0]!.toUpperCase() + state.season.slice(1)
  return state.year < 0 ? `${season}, ${-state.year} BC` : `${season}, AD ${state.year}`
}

export const panelBase: React.CSSProperties = {
  padding: '10px 14px', minWidth: 220,
  background: 'rgba(236, 220, 180, 0.94)', border: '1px solid #6b5634', borderRadius: 4,
  fontFamily: 'Georgia, "Times New Roman", serif', color: '#3b2a1a', boxShadow: '0 2px 8px rgba(59,42,26,0.25)',
}
const panel: React.CSSProperties = { ...panelBase, position: 'absolute', top: 12, left: 12 }
export const button: React.CSSProperties = {
  fontFamily: 'inherit', fontSize: 14, color: '#3b2a1a', background: '#f4e8c8',
  border: '1px solid #6b5634', borderRadius: 3, padding: '4px 10px', cursor: 'pointer',
}

export function Hud({ state, message, onEndTurn, onSave, onLoad }: Props) {
  return (
    <div style={panel}>
      <div style={{ fontSize: 20 }}>{seasonLabel(state)}</div>
      <div style={{ fontSize: 13, opacity: 0.75 }}>Turn {state.turn + 1}</div>
      <div style={{ fontSize: 14, margin: '4px 0 8px' }}>{treasuryLine(state)}</div>
      {supplyWarnings(state).map(w => (
        <div key={w} style={{ fontSize: 13, color: '#8b3a2b', marginBottom: 4 }}>{w}</div>
      ))}
      <div style={{ display: 'flex', gap: 6 }}>
        <button style={{ ...button, fontWeight: 'bold' }} onClick={onEndTurn}>End turn</button>
        <button style={button} onClick={onSave}>Save</button>
        <button style={button} onClick={onLoad}>Load</button>
      </div>
      <div role="status" style={{ fontSize: 14, marginTop: 8, minHeight: 18, fontStyle: 'italic' }}>{message}</div>
    </div>
  )
}
