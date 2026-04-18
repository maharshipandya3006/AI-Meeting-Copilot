import { useState, useRef, useEffect } from 'react'
import { Send } from 'lucide-react'


function MessageBubble({ message }) {
  const isUser = message.role === 'user'

  return (
    <div className={`msg ${isUser ? 'msg--user' : 'msg--assistant'}`}>
      {/* Suggestion origin label */}
      {!isUser && message.suggestion && (
        <div className="msg-origin">
          <span className="msg-origin-dot" />
          {message.suggestion.title}
        </div>
      )}

      <div className="msg-bubble">
        <div className="msg-content">
          {/* Simple line-break-aware text render */}
          {message.content.split('\n').map((line, i) => (
            <span key={i}>
              {line}
              {i < message.content.split('\n').length - 1 && <br />}
            </span>
          ))}
          {message.streaming && <span className="cursor-blink">▋</span>}
        </div>
      </div>

      <div className="msg-time">{message.time}</div>
    </div>
  )
}

// Main Panel
export function ChatPanel({ messages, onSendMessage, isLoading }) {
  const [input, setInput] = useState('')
  const bodyRef  = useRef(null)
  const inputRef = useRef(null)

  // Auto-scroll on new messages / streaming updates
  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    }
  }, [messages])

  const handleSend = () => {
    const text = input.trim()
    if (!text || isLoading) return
    setInput('')
    onSendMessage(text)
    // Re-focus the textarea after sending
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Auto-resize textarea
  const handleInput = (e) => {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
  }

  return (
    <section className="panel chat-panel">
      {/* ── Header ── */}
      <header className="panel-header">
        <div className="panel-title">
          <span className="panel-icon">💬</span>
          Chat
        </div>
        {messages.length > 0 && (
          <span className="msg-count">{messages.filter(m => m.role === 'user').length} questions</span>
        )}
      </header>

      {/* ── Body ── */}
      <div className="panel-body" ref={bodyRef}>
        {messages.length === 0 ? (
          <div className="empty-state">
            Click a suggestion for a detailed answer, or type any question about your meeting.
          </div>
        ) : (
          <div className="messages">
            {messages.map((msg, i) => (
              <MessageBubble key={i} message={msg} />
            ))}
          </div>
        )}
      </div>

      {/* ── Input area ── */}
      <div className="chat-input-wrap">
        <textarea
          ref={inputRef}
          value={input}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          placeholder="Ask about your meeting… (Enter to send)"
          className="chat-input"
          rows={1}
          disabled={isLoading}
        />
        <button
          className="send-btn"
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          title="Send (Enter)"
        >
          <Send size={16} />
        </button>
      </div>
    </section>
  )
}
