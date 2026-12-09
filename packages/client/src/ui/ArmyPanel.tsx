import type { ArmyInfo } from './armyInfo'
import { button, panelBase } from './Hud'

interface Props {
  info: ArmyInfo
  onDisband(): void
}

export function ArmyPanel({ info, onDisband }: Props) {
  return (
    <div style={panelBase} aria-label={`${info.name} army panel`}>
      <div style={{ fontSize: 18 }}>{info.name}</div>
      <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 6 }}>
        {info.totalMen.toLocaleString('en-US')} men · {info.movementLeft} movement left
      </div>
      <div style={{ fontSize: 13 }}>
        {info.units.length === 0 ? 'No units yet' : info.units.map(u => <div key={u.id}>{u.name}: {u.men} men</div>)}
      </div>
      <button style={{ ...button, marginTop: 8 }} onClick={onDisband}>Disband</button>
    </div>
  )
}
