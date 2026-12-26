import { useEffect, useMemo, useState } from 'react';
import {
  CALCULUS_VOLUMES,
  findVolume,
  getCatalogStats,
  openStaxSectionUrl,
} from '../data/catalog';
import { searchCatalog } from '../lib/catalog-search';
import { Link } from '../lib/router';
import type { SectionStatus, VolumeSpec } from '../visualizations/types';

interface HomePageProps {
  initialVolumeSlug?: string;
}

type StatusFilter = 'all' | 'interactive' | 'stub';

const STATUS_LABELS: Record<SectionStatus, string> = {
  interactive: 'Live',
  stub: 'Next Up',
  planned: 'Planned',
};

export function HomePage({ initialVolumeSlug }: HomePageProps) {
  const initialVol = findVolume(initialVolumeSlug ?? '') ?? CALCULUS_VOLUMES[0];
  const [selectedVolumeId, setSelectedVolumeId] = useState<VolumeSpec['id']>(initialVol.id);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const matched = findVolume(initialVolumeSlug ?? '');
    if (matched) {
      setSelectedVolumeId(matched.id);
    }
  }, [initialVolumeSlug]);

  const stats = useMemo(() => getCatalogStats(), []);
  const volume =
    CALCULUS_VOLUMES.find((v) => v.id === selectedVolumeId) ?? CALCULUS_VOLUMES[0];

  const results = useMemo(() => searchCatalog(volume, query), [volume, query]);
  const showStatus = results.some((chapter) =>
    chapter.sections.some((section) => section.status !== 'interactive'),
  );
  const filteredChapters = !showStatus || statusFilter === 'all' ? results : results
    .map((chapter) => ({
      ...chapter,
      sections: chapter.sections.filter((section) =>
        statusFilter === 'interactive' ? section.status === 'interactive' : section.status !== 'planned',
      ),
    }))
    .filter((chapter) => chapter.sections.length > 0);

  return (
    <div className="container">
      <section className="surface-card hero-panel">
        <div>
          <span className="eyebrow">Playable Calculus Intuition</span>
          <h1 className="hero-title">
            See how calculus fits together—before you compute a single thing.
          </h1>
          <p className="hero-copy">
            Interactive visual companions mapped section-by-section to OpenStax Calculus Volumes 1, 2,
            and 3. Drag curves, zoom into local linearity, and build geometric intuition you can feel.
          </p>
          <div className="hero-actions">
            <Link to="/calculus-volume-1/3-1-defining-the-derivative" className="btn btn-primary">
              Launch §3.1 Secant → Tangent
            </Link>
            <a href="#catalog" className="btn">
              Browse All {stats.sections} Sections
            </a>
          </div>
        </div>

        <div className="hero-stats">
          <div className="stat-tile">
            <div className="stat-value">{stats.volumes}</div>
            <div className="stat-label">OpenStax Volumes</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value">{stats.sections}</div>
            <div className="stat-label">Mapped Sections</div>
          </div>
          <div className="stat-tile">
            <div className="stat-value">{stats.totalVisualizations}</div>
            <div className="stat-label">Live Exhibits</div>
          </div>
        </div>
      </section>

      <div id="catalog" className="catalog-toolbar">
        <div className="volume-tabs" role="tablist" aria-label="Calculus Volumes">
          {CALCULUS_VOLUMES.map((vol) => (
            <button
              key={vol.id}
              type="button"
              role="tab"
              aria-selected={vol.id === volume.id}
              className={`volume-tab ${vol.id === volume.id ? 'is-active' : ''}`}
              onClick={() => setSelectedVolumeId(vol.id)}
            >
              <span>{vol.shortTitle}</span>
            </button>
          ))}
        </div>

        <div className="filter-group">
          <input
            type="search"
            className="search-input"
            placeholder="Find a section or exhibit…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter sections and exhibits"
          />
          {showStatus && (['all', 'interactive', 'stub'] as StatusFilter[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`btn btn-sm ${statusFilter === mode ? 'is-selected' : ''}`}
              onClick={() => setStatusFilter(mode)}
            >
              {mode === 'all' ? 'All' : mode === 'interactive' ? 'Live' : 'Live + Next Up'}
            </button>
          ))}
        </div>
      </div>

      <div className="surface-card volume-banner">
        <div>
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem' }}>
            {volume.title}
          </strong>
          <span style={{ color: 'var(--text-muted)', marginLeft: '0.75rem', fontSize: '0.9rem' }}>
            {volume.summary}
          </span>
        </div>
        <a
          href={volume.detailsUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-sm"
        >
          OpenStax Book Page ↗
        </a>
      </div>

      {filteredChapters.length === 0 ? (
        <div className="surface-card" style={{ padding: '2rem', textAlign: 'center' }}>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            No sections match “{query}” under the current filter.
          </p>
        </div>
      ) : (
        <div className="chapter-grid">
          {filteredChapters.map((chapter) => (
            <article key={chapter.number} className="surface-card chapter-card">
              <div className="chapter-heading">
                <h2 className="chapter-title">{chapter.title}</h2>
                <span className="chapter-num">Ch. {chapter.number}</span>
              </div>

              <ul className="section-list">
                {chapter.sections.map((section) => (
                  <li key={section.slug}>
                    <Link to={section.path} className="section-row-link">
                      <span className="section-row-main">
                        <span className="section-num">{section.number}</span>
                        <span className="section-name">
                          {section.title}
                          {section.matches.map((item) => (
                            <small key={item.id} style={{ display: 'block' }}>{item.title}</small>
                          ))}
                        </span>
                      </span>
                      <span className={`status-badge status-${section.status}`}>
                        {section.status === 'interactive' &&
                        section.visualizationIds &&
                        section.visualizationIds.length > 1
                          ? `${section.visualizationIds.length} Live`
                          : STATUS_LABELS[section.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 'auto', paddingTop: '0.35rem', fontSize: '0.78rem' }}>
                <a
                  href={openStaxSectionUrl(volume.slug, chapter.sections[0].slug)}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Open chapter in OpenStax ↗
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
