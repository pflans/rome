import type { CityInfo } from './cityInfo'
import { button, panelBase } from './Hud'

interface Props {
  info: CityInfo
  onRecruit(defId: string): void
}

const TIER_NAMES = { village: 'Village', town: 'Town', city: 'City', large_city: 'Large city', metropolis: 'Metropolis' }

export function CityPanel({ info, onRecruit }: Props) {
  return (
    <div style={panelBase} aria-label={`${info.name} city panel`}>
      <div style={{ fontSize: 18 }}>{info.name}</div>
      <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 6 }}>
        {TIER_NAMES[info.tier]} · {info.ownerName} · {info.culture} · {info.population.toLocaleString('en-US')} people
      </div>
      <div style={{ fontSize: 13 }}>
        Garrison: {info.garrison.length === 0 ? 'none' : info.garrison.map(g => `${g.name} (${g.men})`).join(', ')}
      </div>
      {info.recruit && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          <div style={{ fontSize: 13, opacity: 0.8 }}>Recruit</div>
          {info.recruit.map(r => (
            <button
              key={r.defId}
              style={{ ...button, textAlign: 'left', opacity: r.blocked ? 0.5 : 1, cursor: r.blocked ? 'not-allowed' : 'pointer' }}
              disabled={r.blocked !== null}
              title={r.blocked ?? undefined}
              onClick={() => onRecruit(r.defId)}
            >
              {r.name}: {r.gold} gold, {r.men} men
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
