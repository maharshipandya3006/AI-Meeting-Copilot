import { useEffect, useRef } from 'react'
import { Mic, MicOff, AlertTriangle } from 'lucide-react'

export function TranscriptPanel({
  isRecording,
  transcript,
  isTranscribing,
  recordingError,
  onStart,
  onStop,
}) {
  const bodyRef = useRef(null)

  // Auto-scroll to bottom whenever transcript grows
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    }
  }, [transcript, isTranscribing])

  const fullText = transcript.map(c => c.text).join(' ')

  return (
    <section className="panel transcript-panel">
      {/* ── Header ── */}
      <header className="panel-header">
        <div className="panel-title">
          <span className="panel-icon">📝</span>
          Transcript
        </div>
        <button
          className={`mic-btn ${isRecording ? 'active' : ''}`}
          onClick={isRecording ? onStop : onStart}
          title={isRecording ? 'Stop recording' : 'Start recording'}
        >
          {isRecording ? <MicOff size={15} /> : <Mic size={15} />}
          {isRecording ? 'Stop' : 'Record'}
        </button>
      </header>

      {/* ── Error banner ── */}
      {recordingError && (
        <div className="error-banner">
          <AlertTriangle size={13} />
          <span>{recordingError}</span>
        </div>
      )}

      {/* ── Body ── */}
      <div className="panel-body" ref={bodyRef}>
        {transcript.length === 0 && !isTranscribing ? (
          <div className="empty-state">
            {isRecording
              ? 'Listening… transcript will appear in ~30 s'
              : 'Press Record to start capturing your meeting'}
          </div>
        ) : (
          <div className="transcript-lines">
            {transcript.map((chunk, i) => (
              <div key={i} className="transcript-line">
                <span className="ts-time">{chunk.time}</span>
                <span className="ts-text">{chunk.text}</span>
              </div>
            ))}
            {isTranscribing && (
              <div className="transcript-line transcribing">
                <span className="ts-time">…</span>
                <span className="ts-text pulse">Transcribing…</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <footer className="panel-footer">
        {isRecording ? (
          <span className="recording-badge">
            <span className="rec-dot" /> REC
          </span>
        ) : (
          <span className="word-count">
            {fullText.split(/\s+/).filter(Boolean).length} words
          </span>
        )}
      </footer>
    </section>
  )
}
