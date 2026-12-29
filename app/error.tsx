'use client'
export default function ErrorPage() {
  return (
    <section className="empty" role="alert">
      <h1>Unable to load this page</h1>
      <p>The catalogue or database is unavailable. Please try again shortly.</p>
      <button className="button" onClick={() => location.reload()}>
        Try again
      </button>
    </section>
  )
}
