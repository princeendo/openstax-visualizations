import { CALCULUS_VOLUMES } from '../data/catalog';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <span>
          Intuition companions for OpenStax Calculus (CC BY 4.0 textbook reference). Built as a static web app.
        </span>
        <div className="footer-links">
          {CALCULUS_VOLUMES.map((vol) => (
            <a key={vol.id} href={vol.detailsUrl} target="_blank" rel="noreferrer">
              {vol.shortTitle} ↗
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
