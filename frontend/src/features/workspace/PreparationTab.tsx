import { useState } from 'react'

const steps = [
  'Сформулировать короткий рассказ о себе и своём направлении',
  'Подготовить примеры проектов и своего вклада в них',
  'Записать вопросы о задачах, команде и формате работы',
]

export default function PreparationTab() {
  const [checked, setChecked] = useState<boolean[]>(steps.map(() => false))
  const completed = checked.filter(Boolean).length

  return <section className="workspace-content">
    <p className="jobs-eyebrow">МАЛЕНЬКИЕ ШАГИ К УВЕРЕННОСТИ</p>
    <h1>Подготовка</h1>
    <p className="workspace-lead">Соберите основу для отклика и спокойно подготовьтесь к собеседованию.</p>
    <div className="preparation-grid">
      <section className="preparation-card">
        <div className="preparation-card-heading"><h2>План подготовки</h2><span>{completed} из {steps.length}</span></div>
        {steps.map((step, index) => <label className="preparation-step" key={step}>
          <input
            type="checkbox"
            checked={checked[index]}
            onChange={(event) => setChecked((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.checked : item))}
          />
          <span>{step}</span>
        </label>)}
      </section>
      <section className="preparation-card">
        <h2>Продолжить подготовку</h2>
        <p>Пройдите короткую практику и освежите полезные рекомендации.</p>
        <div className="preparation-links">
          <a href="/tests">Пройти тестирование <span>→</span></a>
          <a href="/knowledge">Открыть базу знаний <span>→</span></a>
        </div>
      </section>
    </div>
  </section>
}
