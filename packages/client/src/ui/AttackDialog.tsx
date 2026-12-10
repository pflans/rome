import type { AttackDialogInfo } from './attackDialog'
import { button, panelBase } from './Hud'

interface Props {
  info: AttackDialogInfo
  onAttack(): void
  onSiege(): void
  onWithdraw(): void
  onLift(): void
}

export const modal: React.CSSProperties = {
  ...panelBase, position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', minWidth: 320, maxWidth: 460,
}

const men = (n: number) => n.toLocaleString('en-US')
const walls = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

export function AttackDialog({ info, onAttack, onSiege, onWithdraw, onLift }: Props) {
  const choices = info.siege
    ? [
        { label: 'Attack', hint: 'Storm the walls now', blocked: info.attack, act: onAttack },
        { label: 'Lift siege', hint: 'End the siege; the city keeps what it lost', blocked: null, act: onLift },
      ]
    : [
        { label: 'Attack', hint: 'Storm the walls now', blocked: info.attack, act: onAttack },
        { label: 'Siege', hint: 'Surround the city and starve it out', blocked: info.startSiege, act: onSiege },
        { label: 'Withdraw', hint: 'Fall back with the movement left', blocked: info.withdraw, act: onWithdraw },
      ]
  const title = info.siege ? `Siege of ${info.cityName}` : `Assault ${info.cityName}`
  return (
    <div style={modal} role="dialog" aria-label={title}>
      <div style={{ fontSize: 20, marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 14 }}>{info.armyName}: {info.attacker.units} units, {men(info.attacker.men)} men</div>
      <div style={{ fontSize: 14 }}>
        {info.defender ? `Garrison: ${info.defender.units} units, ${men(info.defender.men)} men` : 'Garrison: unknown'}
      </div>
      {info.siege ? (
        <div style={{ fontSize: 14, margin: '6px 0 10px' }}>
          <div>Turn {info.siege.turns} of the siege</div>
          <div>{info.siege.starving ? 'The garrison is starving' : `Food: ${info.siege.food}, eats ${info.siege.foodPerTurn} a season`}</div>
          <div>Walls: {walls(info.walls)}</div>
        </div>
      ) : (
        <div style={{ fontSize: 14, marginBottom: 10 }}>Walls: {walls(info.walls)}</div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {choices.map(c => (
          <button
            key={c.label}
            style={{ ...button, textAlign: 'left', opacity: c.blocked ? 0.5 : 1, cursor: c.blocked ? 'not-allowed' : 'pointer' }}
            disabled={c.blocked !== null}
            title={c.blocked ?? undefined}
            onClick={c.act}
          >
            <b>{c.label}</b> <span style={{ fontSize: 12, opacity: 0.8 }}>{c.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
