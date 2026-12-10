import type { CityInfo } from './cityInfo'
import { button, panelBase } from './Hud'

interface Props {
  info: CityInfo
  onRecruit(defId: string): void
  onHire(followerId: string): void
}

const TIER_NAMES = { village: 'Village', town: 'Town', city: 'City', large_city: 'Large city', metropolis: 'Metropolis' }

export function CityPanel({ info, onRecruit, onHire }: Props) {
  return (
    <div style={panelBase} aria-label={`${info.name} city panel`}>
      <div style={{ fontSize: 18 }}>{info.name}</div>
      <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 6 }}>
        {TIER_NAMES[info.tier]} · {info.ownerName} · {info.culture} · {info.population.toLocaleString('en-US')} people
      </div>
      {info.siege && (
        <div style={{ fontSize: 13, color: '#7a1f14' }}>
          Under siege: {info.siege.turns} {info.siege.turns === 1 ? 'season' : 'seasons'}, food {info.siege.food}, walls damaged {info.siege.wallDamage}
        </div>
      )}
      {info.ravagedSeasons > 0 && (
        <div style={{ fontSize: 13, color: '#8b3a2b' }}>Ravaged: {info.ravagedSeasons} more {info.ravagedSeasons === 1 ? 'season' : 'seasons'}</div>
      )}
      {info.garrison && (
        <div style={{ fontSize: 13 }}>
          Garrison: {info.garrison.length === 0 ? 'none' : info.garrison.map(g => `${g.name} (${g.men})`).join(', ')}
        </div>
      )}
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
      {info.hire && info.hire.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
          <div style={{ fontSize: 13, opacity: 0.8 }}>Camp followers</div>
          {info.hire.map(h => (
            <button
              key={h.followerId}
              style={{ ...button, textAlign: 'left', opacity: h.blocked ? 0.5 : 1, cursor: h.blocked ? 'not-allowed' : 'pointer' }}
              disabled={h.blocked !== null}
              title={h.blocked ?? undefined}
              onClick={() => onHire(h.followerId)}
            >
              {h.name}: {h.gold} gold
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
