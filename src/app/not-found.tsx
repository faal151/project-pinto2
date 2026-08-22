import Link from "next/link";
import "./status-pages.css";

export default function NotFound() {
  return (
    <main className="status-page">
      <div className="status-grid" aria-hidden="true" />
      <section className="glass-panel status-panel">
        <i className="status-hud tl" aria-hidden="true" /><i className="status-hud tr" aria-hidden="true" />
        <i className="status-hud bl" aria-hidden="true" /><i className="status-hud br" aria-hidden="true" />
        <p className="status-code"><b>{"//"}</b> 404 · SIGNAL LOST</p>
        <h1 className="status-title">LOST IN<br />THE <em>ARENA.</em></h1>
        <p className="status-copy">The route you&apos;re looking for doesn&apos;t exist or has moved. Return to known ground and pick your next match.</p>
        <div className="status-actions">
          <Link className="button" href="/">BACK TO HOME</Link>
          <Link className="button button-ghost" href="/tournaments">EXPLORE TOURNAMENTS</Link>
        </div>
      </section>
    </main>
  );
}
