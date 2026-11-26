import { Link, useRouter } from '../lib/router';
import { THEME_OPTIONS, useTheme } from '../lib/theme';

export function Header() {
  const { route } = useRouter();
  const { theme, setTheme } = useTheme();

  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="brand-group">
          <Link to="/" className="brand-mark">
            <span className="brand-glyph" aria-hidden="true">
              ∫
            </span>
            <span>OpenStax Calculus Lab</span>
          </Link>

          <nav className="header-nav" aria-label="Primary">
            <Link
              to="/"
              className={`nav-link ${route.kind === 'home' ? 'is-active' : ''}`}
            >
              Catalog
            </Link>
          </nav>
        </div>

        <div className="theme-switcher" role="group" aria-label="Visual aesthetic">
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`theme-pill ${theme === opt.id ? 'is-active' : ''}`}
              onClick={() => setTheme(opt.id)}
              title={`${opt.name}: ${opt.tagline}`}
            >
              <span
                className="theme-dot"
                style={{ backgroundColor: opt.swatches[1] }}
                aria-hidden="true"
              />
              <span>{opt.name}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
