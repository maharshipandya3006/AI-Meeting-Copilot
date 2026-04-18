import { useState } from 'react'
import { X, Eye, EyeOff } from 'lucide-react'


function FieldGroup({ label, hint, children }) {
  return (
    <label className="field-group">
      <span className="field-label">{label}</span>
      {hint && <span className="field-hint">{hint}</span>}
      {children}
    </label>
  )
}

// Main Model
export function SettingsModal({ settings, apiKey, onSave, onClose }) {
  const [localKey, setLocalKey]           = useState(apiKey)
  const [localSettings, setLocalSettings] = useState({ ...settings })
  const [showKey, setShowKey]             = useState(false)

  const update = (key, value) =>
    setLocalSettings(prev => ({ ...prev, [key]: value }))

  const handleSave = () => {
    onSave(localKey.trim(), localSettings)
  }

  const handleBackdrop = (e) => {
    if (e.target === e.currentTarget) onClose()
  }

  return (
    <div className="modal-backdrop" onClick={handleBackdrop}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Settings">
        {/* ── Header ── */}
        <div className="modal-header">
          <h2>Settings</h2>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* API Key */}
          <section className="settings-section">
            <h3>API Configuration</h3>

            <FieldGroup label="Groq API Key" hint="Your key is stored in localStorage only.">
              <div className="api-key-wrap">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={localKey}
                  onChange={e => setLocalKey(e.target.value)}
                  placeholder="gsk_…"
                  className="settings-input"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  className="toggle-key-btn"
                  onClick={() => setShowKey(v => !v)}
                  type="button"
                  title={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </FieldGroup>

            <FieldGroup label="Suggestions / Chat Model">
              <input
                type="text"
                value={localSettings.suggestionModel}
                onChange={e => {
                  update('suggestionModel', e.target.value)
                  update('chatModel', e.target.value)
                }}
                className="settings-input"
              />
            </FieldGroup>

            <FieldGroup label="Transcription Model">
              <input
                type="text"
                value={localSettings.transcriptionModel}
                onChange={e => update('transcriptionModel', e.target.value)}
                className="settings-input"
              />
            </FieldGroup>
          </section>

          {/* Timing & context */}
          <section className="settings-section">
            <h3>Timing &amp; Context Windows</h3>

            <FieldGroup
              label="Suggestion interval (ms)"
              hint="How often suggestions auto-refresh while recording."
            >
              <input
                type="number"
                value={localSettings.suggestionIntervalMs}
                onChange={e => update('suggestionIntervalMs', Number(e.target.value))}
                min={10000}
                step={5000}
                className="settings-input"
              />
            </FieldGroup>

            <FieldGroup
              label="Recent context window (chars)"
              hint="Characters of recent transcript sent as primary signal."
            >
              <input
                type="number"
                value={localSettings.contextWindowRecent}
                onChange={e => update('contextWindowRecent', Number(e.target.value))}
                min={500}
                step={250}
                className="settings-input"
              />
            </FieldGroup>

            <FieldGroup
              label="Full context window — suggestions (chars)"
              hint="Characters of full transcript for background context."
            >
              <input
                type="number"
                value={localSettings.contextWindowSuggestions}
                onChange={e => update('contextWindowSuggestions', Number(e.target.value))}
                min={1000}
                step={500}
                className="settings-input"
              />
            </FieldGroup>

            <FieldGroup
              label="Context window — chat (chars)"
              hint="Characters of transcript injected into chat / expanded answers."
            >
              <input
                type="number"
                value={localSettings.contextWindowChat}
                onChange={e => update('contextWindowChat', Number(e.target.value))}
                min={1000}
                step={1000}
                className="settings-input"
              />
            </FieldGroup>
          </section>

          {/* Prompts */}
          <section className="settings-section">
            <h3>Prompts</h3>

            <FieldGroup
              label="Live Suggestions Prompt"
              hint="Placeholders: {recentTranscript}, {fullTranscript}"
            >
              <textarea
                value={localSettings.suggestionPrompt}
                onChange={e => update('suggestionPrompt', e.target.value)}
                className="settings-textarea"
                rows={10}
                spellCheck={false}
              />
            </FieldGroup>

            <FieldGroup
              label="Expanded Answer Prompt (on card click)"
              hint="Placeholders: {type}, {title}, {preview}, {transcript}"
            >
              <textarea
                value={localSettings.expandedAnswerPrompt}
                onChange={e => update('expandedAnswerPrompt', e.target.value)}
                className="settings-textarea"
                rows={8}
                spellCheck={false}
              />
            </FieldGroup>

            <FieldGroup
              label="Chat System Prompt"
              hint="Placeholder: {transcript}"
            >
              <textarea
                value={localSettings.chatPrompt}
                onChange={e => update('chatPrompt', e.target.value)}
                className="settings-textarea"
                rows={5}
                spellCheck={false}
              />
            </FieldGroup>
          </section>
        </div>

        {/* ── Footer ── */}
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Save &amp; Close</button>
        </div>
      </div>
    </div>
  )
}
