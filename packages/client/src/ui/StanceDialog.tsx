import type { AssaultInfo } from './assaultInfo'
import { button, panelBase } from './Hud'

interface Props {
  info: AssaultInfo
  onAttack(): void
  onWithdraw(): void
}

export const modal: React.CSSProperties = {
  ...panelBase, position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', minWidth: 320, maxWidth: 460,
}

const men = (n: number) => n.toLocaleString('en-US')

export function StanceDialog({ info, onAttack, onWithdraw }: Props) {
  const choices = [
    { label: 'Attack', hint: 'Charge hard: more losses on both sides', act: onAttack },
    { label: 'Withdraw', hint: 'Fall back with the movement left', act: onWithdraw },
  ]
  return (
    <div style={modal} role="dialog" aria-label={`Assault ${info.cityName}`}>
      <div style={{ fontSize: 20, marginBottom: 6 }}>Assault {info.cityName}</div>
      <div style={{ fontSize: 14 }}>{info.armyName}: {info.attacker.units} units, {men(info.attacker.men)} men</div>
      <div style={{ fontSize: 14, marginBottom: 10 }}>
        {info.defender
          ? `Garrison: ${info.defender.units} units, ${men(info.defender.men)} men${info.walls ? ', walls' : ''}`
          : 'Garrison: unknown'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {choices.map(c => (
          <button key={c.label} style={{ ...button, textAlign: 'left' }} onClick={c.act}>
            <b>{c.label}</b> <span style={{ fontSize: 12, opacity: 0.8 }}>{c.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
