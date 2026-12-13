import { useState } from 'react'
import { questions } from '../../features/services/content'

export default function FaqPage() {
  const [openQuestion, setOpenQuestion] = useState<number | null>(0)

  return <>
    <p className="jobs-eyebrow">МЫ ПОМОЖЕМ РАЗОБРАТЬСЯ</p>
    <h1>Частые вопросы</h1>
    <p className="service-lead">Короткие ответы о поиске, стажировках и возможностях Jobly.</p>
    <div className="faq-list">
      {questions.map(([question, response], index) => <article className={`service-card faq-item${openQuestion === index ? ' is-open' : ''}`} key={question}>
        <button onClick={() => setOpenQuestion(openQuestion === index ? null : index)} aria-expanded={openQuestion === index}>
          <span>{question}</span><b className="faq-chevron" aria-hidden="true">{openQuestion === index ? '∨' : '>'}</b>
        </button>
        <div className="faq-answer"><div><p>{response}</p></div></div>
      </article>)}
    </div>
  </>
}
