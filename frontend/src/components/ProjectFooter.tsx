export default function ProjectFooter() {
  return <footer className="project-footer">
    <a className="footer-brand" href="/">jobly<span>.</span></a>
    <p>Разрабатывается как учебный проект для зачёта.</p>
    <p>Команда разработки Jobly · Поиск работы в IT</p>
    <a href="/support">Обратная связь</a>
    <small>© {new Date().getFullYear()} Jobly</small>
  </footer>
}
