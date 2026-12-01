import { SPEEDS, type useReadAloud } from '../lib/readAloud'
import { Icon } from '../ui'

/** ▶/⏸, ■ and speed for 聽整段. */
export default function ReadAloudBar({ player, total }: { player: ReturnType<typeof useReadAloud>; total: number }) {
  const { status, at, rate } = player
  const playing = status === 'playing'
  return (
    <div className="card player" role="group" aria-label="聽整段">
      <div className="row gap">
        <button className="player-main" aria-label={playing ? '暫停' : status === 'paused' ? '繼續播放' : '播放整段'}
          onClick={playing ? player.pause : player.play}>
          <Icon name={playing ? 'pause' : 'play'} size={22} />
        </button>
        <button className="icon-btn" aria-label="停止" disabled={status === 'idle'} onClick={player.stop}>
          <Icon name="stop" />
        </button>
        <span className="grow muted small">
          {status === 'idle' ? '聽整段' : `第 ${at + 1} / ${total} 句${status === 'paused' ? ' · 已暫停' : ''}`}
        </span>
        <div className="seg" role="radiogroup" aria-label="速度">
          {SPEEDS.map(s => (
            <button key={s.label} role="radio" aria-checked={rate === s.rate} className={rate === s.rate ? 'on' : ''}
              onClick={() => player.setRate(s.rate)}>{s.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
