import { useState, useCallback, useEffect, useRef } from 'react'
import { Settings, Download } from 'lucide-react'

import { TranscriptPanel }  from './components/TranscriptPanel.jsx'
import { SuggestionsPanel } from './components/SuggestionsPanel.jsx'
import { ChatPanel }        from './components/ChatPanel.jsx'
import { SettingsModal }    from './components/SettingsModal.jsx'

import { useAudioRecorder } from './hooks/useAudioRecorder.js'
import {
  transcribeAudio,
  getSuggestions,
  getExpandedAnswer,
  getChatCompletion,
  readStream,
} from './services/groqApi.js'
import { exportSession }    from './utils/exportSession.js'
import { DEFAULT_SETTINGS } from './utils/constants.js'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function loadSettings() {
  try {
    const stored = localStorage.getItem('twinmind_settings')
    if (!stored) return DEFAULT_SETTINGS
    // Merge stored over defaults so new keys added in DEFAULT_SETTINGS still appear
    return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

// ─── App ─────────────────────────────────────────────────────────────────────

export default function App() {
  // ── Persistent state ──
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('groq_api_key') ?? '')
  const [settings, setSettings] = useState(loadSettings)
  const [showSettings, setShowSettings] = useState(false)

  // Show settings modal on first load if no API key
  useEffect(() => {
    if (!apiKey) setShowSettings(true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Transcript ──
  const [transcript, setTranscript]     = useState([])
  const [isTranscribing, setTranscribing] = useState(false)

  // ── Suggestions ──
  const [suggestionBatches, setSuggestionBatches] = useState([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [lastUpdated, setLastUpdated]   = useState(null)

  // ── Chat ──
  const [chatMessages, setChatMessages] = useState([])
  const [chatLoading, setChatLoading]   = useState(false)

  // ── Refs for stable callbacks ──
  const transcriptRef = useRef([])
  const apiKeyRef     = useRef(apiKey)
  const settingsRef   = useRef(settings)

  useEffect(() => { transcriptRef.current = transcript }, [transcript])
  useEffect(() => { apiKeyRef.current = apiKey },         [apiKey])
  useEffect(() => { settingsRef.current = settings },     [settings])

  // ─── Full transcript text ──────────────────────────────────────────────────

  const getFullText = useCallback(
    () => transcriptRef.current.map(c => c.text).join(' '),
    []
  )

  // ─── Audio chunk handler ─────────────────────────────────────────────────

  const handleAudioChunk = useCallback(async (blob) => {
    if (!apiKeyRef.current) return
    setTranscribing(true)
    try {
      const text = await transcribeAudio(blob, apiKeyRef.current, settingsRef.current.transcriptionModel)
      if (text) {
        const chunk = { text, time: now() }
        setTranscript(prev => [...prev, chunk])
      }
    } catch (err) {
      console.error('[Transcription]', err.message)
    } finally {
      setTranscribing(false)
    }
  }, [])

  const { isRecording, error: recorderError, startRecording, stopRecording } =
    useAudioRecorder({
      onAudioChunk: handleAudioChunk,
      chunkIntervalMs: settings.audioChunkIntervalMs ?? 30000,
    })

  // ─── Suggestions refresh ─────────────────────────────────────────────────

  const refreshSuggestions = useCallback(async () => {
    const full   = getFullText()
    const key    = apiKeyRef.current
    const cfg    = settingsRef.current

    if (!full.trim()) return
    if (!key) { setShowSettings(true); return }

    setSuggestionsLoading(true)
    try {
      const recent = full.slice(-cfg.contextWindowRecent)
      const ctx    = full.slice(-cfg.contextWindowSuggestions)

      const suggestions = await getSuggestions(recent, ctx, cfg, key)
      if (suggestions.length > 0) {
        setSuggestionBatches(prev => [
          { suggestions, time: now(), timestamp: Date.now() },
          ...prev,
        ])
        setLastUpdated(now())
      }
    } catch (err) {
      console.error('[Suggestions]', err.message)
    } finally {
      setSuggestionsLoading(false)
    }
  }, [getFullText])

  // Auto-refresh suggestions while recording
  useEffect(() => {
    if (!isRecording) return
    const id = setInterval(refreshSuggestions, settings.suggestionIntervalMs)
    return () => clearInterval(id)
  }, [isRecording, settings.suggestionIntervalMs, refreshSuggestions])

  // ─── Suggestion card click → expanded answer ─────────────────────────────

  const handleSelectSuggestion = useCallback(async (suggestion) => {
    const key = apiKeyRef.current
    if (!key) { setShowSettings(true); return }

    const userMsg = {
      role: 'user',
      content: `**${suggestion.title}**\n\n${suggestion.preview}`,
      suggestion,
      time: now(),
    }
    const assistantMsg = {
      role: 'assistant',
      content: '',
      streaming: true,
      time: now(),
    }

    setChatMessages(prev => [...prev, userMsg, assistantMsg])
    setChatLoading(true)

    try {
      const res = await getExpandedAnswer(suggestion, getFullText(), settingsRef.current, key)
      await readStream(res, (partial) => {
        setChatMessages(prev => {
          const msgs = [...prev]
          msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], content: partial }
          return msgs
        })
      })
    } catch (err) {
      console.error('[ExpandedAnswer]', err.message)
      setChatMessages(prev => {
        const msgs = [...prev]
        msgs[msgs.length - 1] = {
          ...msgs[msgs.length - 1],
          content: `⚠ Error: ${err.message}`,
        }
        return msgs
      })
    } finally {
      setChatMessages(prev => {
        const msgs = [...prev]
        msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], streaming: false }
        return msgs
      })
      setChatLoading(false)
    }
  }, [getFullText])

  // ─── Direct chat message ──────────────────────────────────────────────────

  const handleSendMessage = useCallback(async (text) => {
    const key = apiKeyRef.current
    if (!key) { setShowSettings(true); return }

    const userMsg     = { role: 'user', content: text, time: now() }
    const assistantMsg = { role: 'assistant', content: '', streaming: true, time: now() }

    // Capture current messages (before setState) for the API call
    const history = chatMessages
      .filter(m => !m.streaming)
      .map(m => ({ role: m.role, content: m.content }))

    setChatMessages(prev => [...prev, userMsg, assistantMsg])
    setChatLoading(true)

    try {
      const apiHistory = [...history, { role: 'user', content: text }]
      const res = await getChatCompletion(apiHistory, getFullText(), settingsRef.current, key)
      await readStream(res, (partial) => {
        setChatMessages(prev => {
          const msgs = [...prev]
          msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], content: partial }
          return msgs
        })
      })
    } catch (err) {
      console.error('[Chat]', err.message)
      setChatMessages(prev => {
        const msgs = [...prev]
        msgs[msgs.length - 1] = {
          ...msgs[msgs.length - 1],
          content: `⚠ Error: ${err.message}`,
        }
        return msgs
      })
    } finally {
      setChatMessages(prev => {
        const msgs = [...prev]
        msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], streaming: false }
        return msgs
      })
      setChatLoading(false)
    }
  }, [chatMessages, getFullText])

  // ─── Settings save ────────────────────────────────────────────────────────

  const handleSaveSettings = useCallback((newKey, newSettings) => {
    setApiKey(newKey)
    setSettings(newSettings)
    localStorage.setItem('groq_api_key', newKey)
    localStorage.setItem('twinmind_settings', JSON.stringify(newSettings))
    setShowSettings(false)
  }, [])

  // ─── Export ───────────────────────────────────────────────────────────────

  const handleExport = useCallback(() => {
    exportSession({ transcript, suggestionBatches, chatMessages })
  }, [transcript, suggestionBatches, chatMessages])

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="app">
      {/* ── App header ── */}
      <header className="app-header">
        <div className="app-brand">
          <span className="brand-icon">⚡</span>
          <span className="brand-name">TwinMind</span>
          <span className="brand-sub">Live Suggestions</span>
        </div>

        <nav className="app-nav">
          {!apiKey && (
            <span className="key-warning" onClick={() => setShowSettings(true)}>
              ⚠ Add Groq API key
            </span>
          )}
          <button className="nav-btn" onClick={handleExport} title="Export session as JSON">
            <Download size={15} /> Export
          </button>
          <button className="nav-btn nav-btn--primary" onClick={() => setShowSettings(true)} title="Settings">
            <Settings size={15} /> Settings
          </button>
        </nav>
      </header>

      {/* ── Three-column layout ── */}
      <main className="app-main">
        <TranscriptPanel
          isRecording={isRecording}
          transcript={transcript}
          isTranscribing={isTranscribing}
          recordingError={recorderError}
          onStart={startRecording}
          onStop={stopRecording}
        />
        <SuggestionsPanel
          suggestionBatches={suggestionBatches}
          onSelectSuggestion={handleSelectSuggestion}
          onRefresh={refreshSuggestions}
          isLoading={suggestionsLoading}
          lastUpdated={lastUpdated}
        />
        <ChatPanel
          messages={chatMessages}
          onSendMessage={handleSendMessage}
          isLoading={chatLoading}
        />
      </main>

      {/* ── Settings modal ── */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          apiKey={apiKey}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}
