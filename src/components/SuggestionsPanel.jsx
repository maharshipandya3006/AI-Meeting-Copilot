import { RefreshCw } from 'lucide-react'


const TYPE_META = {
  ANSWER:        { label: 'Answer',       emoji: '✅', color: '#22c55e' },
  QUESTION:      { label: 'Question',     emoji: '❓', color: '#60a5fa' },
  TALKING_POINT: { label: 'Talking Point',emoji: '💡', color: '#a78bfa' },
  FACT_CHECK:    { label: 'Fact Check',   emoji: '🔍', color: '#fb923c' },
  CLARIFY:       { label: 'Clarify',      emoji: '📖', color: '#34d399' },
}

function getTypeMeta(type) {
  return TYPE_META[type] ?? { label: type, emoji: '•', color: '#8892a4' }
}


function SuggestionCard({ suggestion, onSelect, index }) {
  const meta = getTypeMeta(suggestion.type)

  return (
    <article
      className="suggestion-card"
      style={{ '--card-accent': meta.color }}
      onClick={() => onSelect(suggestion)}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onSelect(suggestion)}
      aria-label={`Suggestion: ${suggestion.title}`}
    >
      <div className="card-type-row">
        <span className="card-type-badge" style={{ color: meta.color }}>
          {meta.emoji} {meta.label}
        </span>
        <span className="card-index">#{index + 1}</span>
      </div>
      <h4 className="card-title">{suggestion.title}</h4>
      <p className="card-preview">{suggestion.preview}</p>
      <div className="card-cta">Tap for full answer →</div>
    </article>
  )
}


function BatchLabel({ time, isLatest }) {
  return (
    <div className={`batch-label ${isLatest ? 'batch-label--new' : 'batch-label--old'}`}>
      {isLatest && <span className="batch-live-dot" />}
      {isLatest ? `Now · ${time}` : time}
    </div>
  )
}


export function SuggestionsPanel({
  suggestionBatches,
  onSelectSuggestion,
  onRefresh,
  isLoading,
  lastUpdated,
}) {
  return (
    <section className="panel suggestions-panel">
      {/* ── Header ── */}
      <header className="panel-header">
        <div className="panel-title">
          <span className="panel-icon">⚡</span>
          Live Suggestions
        </div>
        <button
          className={`refresh-btn ${isLoading ? 'loading' : ''}`}
          onClick={onRefresh}
          disabled={isLoading}
          title="Refresh suggestions now"
        >
          <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
          {isLoading ? 'Updating…' : 'Refresh'}
        </button>
      </header>

      {/* ── Body ── */}
      <div className="panel-body">
        {suggestionBatches.length === 0 ? (
          <div className="empty-state">
            {isLoading
              ? 'Analysing transcript…'
              : 'Suggestions appear here as you speak. Start recording and they will refresh every 30 s.'}
          </div>
        ) : (
          <div className="batches">
            {suggestionBatches.map((batch, bi) => (
              <div key={batch.timestamp} className={`batch ${bi === 0 ? 'batch--latest' : ''}`}>
                <BatchLabel time={batch.time} isLatest={bi === 0} />
                {batch.suggestions.map((s, si) => (
                  <SuggestionCard
                    key={si}
                    suggestion={s}
                    onSelect={onSelectSuggestion}
                    index={si}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <footer className="panel-footer">
        {lastUpdated
          ? `Last updated ${lastUpdated}`
          : 'Auto-refreshes every 30 s while recording'}
      </footer>
    </section>
  )
}
