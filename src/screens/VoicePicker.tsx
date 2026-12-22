import { useEffect, useState } from 'react'
import { currentVoice, englishVoices, onVoicesChange, setVoiceChoice, speak, voiceChoice } from '../lib/speech'
import { Icon } from '../ui'

const SAMPLE = 'You are doing a great job. Keep going, one page at a time.'

/**
 * 朗讀聲音: which English voice reads aloud. Some Apple voices ignore the speed
 * setting, so the two 試聽 buttons let a student hear whether this one changes.
 */
export default function VoicePicker() {
  const [, refresh] = useState(0)
  useEffect(() => onVoicesChange(() => refresh(n => n + 1)), [])
  const voices = englishVoices()
  const chosen = voiceChoice()
  const using = currentVoice()

  if (!('speechSynthesis' in window)) {
    return <div className="muted small">這台裝置不支援朗讀。</div>
  }

  return (
    <div className="stack tight">
      <select className="input" aria-label="朗讀聲音" value={chosen ?? ''}
        onChange={e => void setVoiceChoice(e.target.value || null)}>
        <option value="">自動{!chosen && using ? `（${using.name}）` : ''}</option>
        {voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}
      </select>
      <div className="row gap">
        <button className="btn grow" onClick={() => speak(SAMPLE, 0.6)}><Icon name="volume" size={18} /> 試聽 0.6×</button>
        <button className="btn grow" onClick={() => speak(SAMPLE, 1)}><Icon name="volume" size={18} /> 試聽 1×</button>
      </div>
      <div className="muted small">
        有些聲音不會跟著速度改變。如果兩個試聽聽起來一樣快，換一個聲音再試。
        {voices.length === 0 && ' 找不到英文聲音：請到手機的 設定 → 輔助使用 → 朗讀內容 → 聲音 下載英文語音。'}
      </div>
    </div>
  )
}
