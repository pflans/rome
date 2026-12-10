import type { ArmyInfo } from './armyInfo'
import { button, panelBase } from './Hud'

interface Props {
  info: ArmyInfo
  onDisband(): void
  onForage(): void
  onRavage(): void
  onDismiss(index: number): void
}

const seasons = (n: number) => (n === 1 ? '1 season' : `${n} seasons`)
const small: React.CSSProperties = { ...button, fontSize: 12, padding: '2px 8px' }

export function ArmyPanel({ info, onDisband, onForage, onRavage, onDismiss }: Props) {
  const order = (label: string, blocked: string | null, act: () => void) => (
    <button
      style={{ ...button, opacity: blocked ? 0.5 : 1, cursor: blocked ? 'not-allowed' : 'pointer' }}
      disabled={blocked !== null}
      title={blocked ?? undefined}
      onClick={act}
    >
      {label}
    </button>
  )
  return (
    <div style={panelBase} aria-label={`${info.name} army panel`}>
      <div style={{ fontSize: 18 }}>{info.name}</div>
      <div style={{ fontSize: 13, opacity: 0.8 }}>
        {info.totalMen.toLocaleString('en-US')} men · {info.movementLeft} movement left
      </div>
      <div style={{ fontSize: 13, marginBottom: 6 }}>
        Food {info.food} of {info.capacity}{info.seasonsLeft === null ? '' : ` · ${seasons(info.seasonsLeft)}`}
        {info.bought > 0 && <div style={{ opacity: 0.8 }}>Bought {info.bought} food last season</div>}
        {info.besieging && <div style={{ color: '#7a1f14' }}>Besieging {info.besieging}</div>}
      </div>
      <div style={{ fontSize: 13 }}>
        {info.units.length === 0 ? 'No units yet' : info.units.map(u => <div key={u.id}>{u.name}: {u.men} men</div>)}
      </div>
      {info.followers.length > 0 && (
        <div style={{ fontSize: 13, marginTop: 6 }}>
          <div style={{ opacity: 0.8 }}>Camp followers</div>
          {info.followers.map(f => (
            <div key={f.index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <span>{f.name}</span>
              <button style={small} onClick={() => onDismiss(f.index)}>Dismiss</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        {order('Forage', info.forage, onForage)}
        {order('Ravage', info.ravage, onRavage)}
        <button style={button} onClick={onDisband}>Disband</button>
      </div>
    </div>
  )
}
