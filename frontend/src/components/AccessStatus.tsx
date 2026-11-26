export default function AccessStatus({ retry }: { retry: () => void }) {
  return <main className="access-status">
    <section>
      <span className="brand-icon">J</span>
      <h1>Не удалось проверить вход</h1>
      <p>Проверьте подключение к серверу и попробуйте ещё раз.</p>
      <button type="button" onClick={retry}>Повторить</button>
      <a href="/login">Перейти ко входу</a>
    </section>
  </main>
}
