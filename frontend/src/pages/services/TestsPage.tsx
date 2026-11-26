import { useState } from 'react'
import { quiz } from '../../features/services/content'

export default function TestsPage() {
  const [answer, setAnswer] = useState<number | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const currentQuestion = quiz[questionIndex]

  function continueQuiz() {
    setAnswer(null)
    if (questionIndex + 1 === quiz.length) {
      setDone(true)
      return
    }
    setQuestionIndex((value) => value + 1)
  }

  function restartQuiz() {
    setAnswer(null)
    setQuestionIndex(0)
    setScore(0)
    setDone(false)
  }

  return <>
    <p className="jobs-eyebrow">ПРОВЕРЬТЕ СЕБЯ</p>
    <h1>Тестирование</h1>
    <p className="service-lead">Небольшая практика по поиску работы. Ответы не отправляются на сервер.</p>
    <section className="service-card quiz-card">
      <div className="quiz-progress">Вопрос {questionIndex + 1} из {quiz.length}</div>
      {!done
        ? <>
          <h2>{currentQuestion.question}</h2>
          <div className="quiz-answers">
            {currentQuestion.answers.map((item, index) => <button
              key={item}
              className={answer === index ? (index === currentQuestion.correct ? 'correct' : 'incorrect') : ''}
              disabled={answer !== null}
              onClick={() => {
                setAnswer(index)
                if (index === currentQuestion.correct) setScore((value) => value + 1)
              }}
            >
              {item}
            </button>)}
          </div>
          {answer !== null && <button className="service-primary" onClick={continueQuiz}>
            {questionIndex + 1 === quiz.length ? 'Завершить' : 'Продолжить'} <span>→</span>
          </button>}
        </>
        : <>
          <h2>Практика завершена</h2>
          <p>Правильных ответов: {score} из {quiz.length}.</p>
          <button className="service-primary" onClick={restartQuiz}>Начать заново</button>
        </>}
    </section>
  </>
}
