import './App.css'

function App() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <p className="app-kicker">Chemnitz</p>
        <h1>Chemnitz Live</h1>
        <p className="app-description">
          Abfahrten in deiner Nähe auf einen Blick.
        </p>
      </header>

      <main className="app-main">
        <nav className="mode-navigation" aria-label="Anzeigemodus">
          <button type="button" className="mode-button mode-button-active">
            In meiner Nähe
          </button>
          <button type="button" className="mode-button">
            Favoriten
          </button>
        </nav>

        <section className="mode-panel" aria-labelledby="nearby-heading">
          <div className="section-heading">
            <p className="section-label">Aktueller Modus</p>
            <h2 id="nearby-heading">In meiner Nähe</h2>
          </div>
          <p className="placeholder-message">
            Hier werden später Haltestellen in deiner Nähe angezeigt.
          </p>
        </section>

        <section className="mode-panel" aria-labelledby="favorites-heading">
          <div className="section-heading">
            <p className="section-label">Alternative Ansicht</p>
            <h2 id="favorites-heading">Favoriten</h2>
          </div>
          <p className="placeholder-message">
            Hier kannst du später deine bevorzugten Haltestellen aufrufen.
          </p>
        </section>
      </main>

      <footer className="app-footer">
        <p>Abfahrtsmonitor für den öffentlichen Nahverkehr in Chemnitz.</p>
      </footer>
    </div>
  )
}

export default App
