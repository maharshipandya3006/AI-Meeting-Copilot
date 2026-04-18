/**
 * Exports the full session as a JSON file and triggers a browser download.
 *
 * The exported format includes:
 *   - metadata: export timestamp, session duration
 *   - transcript: array of { time, text }
 *   - suggestions: array of batches, each with { time, timestamp, suggestions[] }
 *   - chat: array of messages { time, role, content, suggestionTitle? }
 */
export function exportSession({ transcript, suggestionBatches, chatMessages }) {
  const now = new Date()

  const payload = {
    metadata: {
      exportedAt: now.toISOString(),
      exportedAtLocal: now.toLocaleString(),
      transcriptChunks: transcript.length,
      suggestionBatches: suggestionBatches.length,
      totalSuggestions: suggestionBatches.reduce((n, b) => n + b.suggestions.length, 0),
      chatMessages: chatMessages.length,
    },
    transcript: transcript.map(c => ({
      time: c.time,
      text: c.text,
    })),
    suggestions: suggestionBatches.map(batch => ({
      time: batch.time,
      timestamp: batch.timestamp,
      suggestions: batch.suggestions.map(s => ({
        type: s.type,
        title: s.title,
        preview: s.preview,
      })),
    })),
    chat: chatMessages.map(m => ({
      time: m.time,
      role: m.role,
      content: m.content,
      ...(m.suggestion ? { fromSuggestion: m.suggestion.title } : {}),
    })),
  }

  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `twinmind-session-${now.toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`
  anchor.click()

  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
