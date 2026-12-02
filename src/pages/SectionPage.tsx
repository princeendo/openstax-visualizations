import { Suspense, useEffect, useState } from 'react';
import { findSection, openStaxSectionUrl } from '../data/catalog';
import { Link } from '../lib/router';
import { getVisualizations } from '../visualizations/registry';
import { SectionMethodChoice } from '../visualizations/method-choice/SectionMethodChoice';
import { sectionActivity } from '../visualizations/method-choice/section-activity';

interface SectionPageProps {
  volumeSlug: string;
  sectionSlug: string;
}

export function SectionPage({ volumeSlug, sectionSlug }: SectionPageProps) {
  const match = findSection(volumeSlug, sectionSlug);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [volumeSlug, sectionSlug]);

  if (!match) {
    return (
      <div className="container">
        <div className="surface-card" style={{ padding: '2rem' }}>
          <h1 className="section-page-title">Section not found</h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            We could not find <code>{volumeSlug}/{sectionSlug}</code> in the OpenStax Calculus catalog.
          </p>
          <Link to="/" className="btn btn-primary">
            Back to Catalog
          </Link>
        </div>
      </div>
    );
  }

  const { volume, chapter, section, prev, next } = match;
  const exhibits = getVisualizations(section.visualizationIds);
  const safeIndex = activeIndex < exhibits.length ? activeIndex : 0;
  const activeExhibit = exhibits[safeIndex];
  const ActiveComponent = activeExhibit?.component;
  const openStaxUrl = openStaxSectionUrl(volume.slug, section.slug);

  return (
    <div className="container">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Catalog</Link>
        <span>/</span>
        <Link to={`/${volume.slug}`}>{volume.shortTitle}</Link>
        <span>/</span>
        <span>
          Ch. {chapter.number}: {chapter.title}
        </span>
        <span>/</span>
        <span>§{section.number}</span>
      </nav>

      <section className="surface-card section-header-card">
        <div>
          <span className="eyebrow">
            {volume.title} · Section {section.number}
          </span>
          <h1 className="section-page-title">{section.title}</h1>
          <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: '68ch' }}>
            {activeExhibit?.subtitle ??
              section.intuitionPrompt ??
              'Interactive intuition stub mapped to this OpenStax section.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`status-badge status-${section.status}`}>
            {section.status === 'interactive'
              ? exhibits.length > 1
                ? `${exhibits.length} Live Exhibits`
                : 'Live Interactive'
              : section.status === 'stub'
                ? 'Queued Stub'
                : 'Planned Stub'}
          </span>
          <a href={openStaxUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
            Read in OpenStax ↗
          </a>
        </div>
      </section>

      {section.status === 'interactive' && (
        <SectionMethodChoice location={sectionActivity(volume, section)} />
      )}

      {exhibits.length > 1 && (
        <div className="exhibit-tabs" role="tablist" aria-label="Section visualizations">
          {exhibits.map((exhibit, idx) => (
            <button
              key={exhibit.id}
              type="button"
              role="tab"
              aria-selected={idx === safeIndex}
              className={`exhibit-tab ${idx === safeIndex ? 'is-active' : ''}`}
              onClick={() => setActiveIndex(idx)}
            >
              <span className="exhibit-index">Exhibit {idx + 1}</span>
              <span>{exhibit.title}</span>
            </button>
          ))}
        </div>
      )}

      {ActiveComponent ? (
        <Suspense
          fallback={
            <div
              className="surface-card"
              style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}
            >
              Loading interactive visualization…
            </div>
          }
        >
          <ActiveComponent key={activeExhibit.id} />
        </Suspense>
      ) : (
        <section className="surface-card stub-panel">
          <div>
            <span className="eyebrow">Intuition Blueprint</span>
            <h2 className="panel-heading" style={{ fontSize: '1.35rem', marginBottom: '0.6rem' }}>
              Visualization Stub for §{section.number} {section.title}
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
              {section.plannedInteraction ??
                'This section is indexed and ready for an intuition-first canvas where students manipulate geometry directly rather than filling out calculator fields.'}
            </p>
            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '1rem' }}>
              <Link to="/calculus-volume-1/3-1-defining-the-derivative" className="btn btn-primary">
                Try Live §3.1 Prototype
              </Link>
              <Link to={`/${volume.slug}`} className="btn">
                Back to {volume.shortTitle}
              </Link>
            </div>
          </div>

          <div className="stub-preview-box">
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.8rem',
                color: 'var(--accent)',
                marginBottom: '0.45rem',
              }}
            >
              {volume.slug} / {section.slug}
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Add a module under <code>src/visualizations/</code> and map{' '}
              <code>visualizationIds</code> in <code>src/data/catalog.ts</code> to light up this
              section.
            </p>
          </div>
        </section>
      )}

      <nav className="section-pager" aria-label="Adjacent sections">
        <div>
          {prev && (
            <Link to={`/${volume.slug}/${prev.slug}`} className="btn btn-sm">
              ← §{prev.number} {prev.title}
            </Link>
          )}
        </div>
        <div>
          {next && (
            <Link to={`/${volume.slug}/${next.slug}`} className="btn btn-sm">
              §{next.number} {next.title} →
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
