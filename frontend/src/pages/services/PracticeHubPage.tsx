import { useState } from 'react'
import PreparationTab from '../../features/workspace/PreparationTab'
import TestsPage from './TestsPage'

type Mode = 'codewars' | 'simulation'

export default function PracticeHubPage({ initialMode = 'codewars' }: { initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode | 'ai'>(initialMode)

  return <div className="practice-hub">
    <h1>Подготовка</h1>
    <p className="service-lead">Решайте задачи, проходите раунды на время или репетируйте ответы с ИИ.</p>
    <nav className="practice-hub-tabs" aria-label="Раздел подготовки">
      <button type="button" className={mode === 'codewars' ? 'active' : ''} aria-pressed={mode === 'codewars'} onClick={() => setMode('codewars')}>Codewars</button>
      <button type="button" className={mode === 'simulation' ? 'active' : ''} aria-pressed={mode === 'simulation'} onClick={() => setMode('simulation')}>Симуляция</button>
      <button type="button" className={mode === 'ai' ? 'active' : ''} aria-pressed={mode === 'ai'} onClick={() => setMode('ai')}>Диалог с ИИ</button>
    </nav>
    <div className="practice-hub-panel" hidden={mode !== 'codewars'}>
      <PreparationTab embedded mode="codewars"/>
    </div>
    <div className="practice-hub-panel" hidden={mode !== 'simulation'}>
      <TestsPage embedded/>
    </div>
    <div className="practice-hub-panel" hidden={mode !== 'ai'}>
      <PreparationTab embedded mode="ai"/>
    </div>
  </div>
}
