import { useState } from 'react'
import PreparationTab from '../../features/workspace/PreparationTab'
import TestsPage from './TestsPage'

type Mode = 'preparation' | 'simulation'

export default function PracticeHubPage({ initialMode = 'preparation' }: { initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode)

  return <div className="practice-hub">
    <p className="jobs-eyebrow">РАЗВИТИЕ НАВЫКОВ</p>
    <h1>Подготовка</h1>
    <p className="service-lead">Выберите формат подготовки: обсудите тему с локальной ИИ-моделью или пройдите тесты из готовой базы заданий.</p>
    <nav className="practice-hub-tabs" aria-label="Формат подготовки">
      <button type="button" className={mode === 'preparation' ? 'active' : ''} aria-pressed={mode === 'preparation'} onClick={() => setMode('preparation')}>Практика с ИИ</button>
      <button type="button" className={mode === 'simulation' ? 'active' : ''} aria-pressed={mode === 'simulation'} onClick={() => setMode('simulation')}>Готовые тесты</button>
    </nav>
    <div className="practice-hub-panel" hidden={mode !== 'preparation'}>
      <PreparationTab embedded/>
    </div>
    <div className="practice-hub-panel" hidden={mode !== 'simulation'}>
      <TestsPage embedded/>
    </div>
  </div>
}
