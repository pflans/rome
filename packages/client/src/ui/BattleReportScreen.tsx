import type { BattleReport } from 'sim'
import { button } from './Hud'
import { modal } from './StanceDialog'

interface Props {
  report: BattleReport
  onClose(): void
}

export function BattleReportScreen({ report, onClose }: Props) {
  return (
    <div style={modal} role="dialog" aria-label={report.title}>
      <div style={{ fontSize: 20 }}>{report.title}</div>
      <div style={{ fontSize: 13, opacity: 0.75, marginBottom: 8 }}>
        {report.rounds === 0 ? 'No fighting' : `${report.rounds} ${report.rounds === 1 ? 'round' : 'rounds'}`}
      </div>
      <div style={{ fontSize: 14, fontStyle: 'italic', marginBottom: 10 }}>
        {report.lines.map((l, i) => <div key={i}>{l}</div>)}
      </div>
      {report.sides.map(side => (
        <div key={side.name} style={{ fontSize: 13, marginBottom: 8 }}>
          <div style={{ fontWeight: 'bold' }}>{side.name}</div>
          {side.units.length === 0 && <div>No units</div>}
          {side.units.map((u, i) => (
            <div key={i}>{u.name}: {u.before} → {u.after}{u.routed ? ', routed' : ''}</div>
          ))}
        </div>
      ))}
      {report.abilities.length > 0 && (
        <div style={{ fontSize: 13, marginBottom: 8 }}>
          Abilities: {report.abilities.map(a => `${a.name} (${a.unitName})`).join(', ')}
        </div>
      )}
      <button style={{ ...button, fontWeight: 'bold' }} onClick={onClose}>Continue</button>
    </div>
  )
}
