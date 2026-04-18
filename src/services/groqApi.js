const GROQ_BASE = 'https://api.groq.com/openai/v1'

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function groqFetch(path, apiKey, init) {
  const res = await fetch(`${GROQ_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...init.headers,
    },
  })

  if (!res.ok) {
    let msg = res.statusText
    try {
      const body = await res.json()
      msg = body?.error?.message || msg
    } catch { /* ignore */ }
    throw new Error(`Groq API error (${res.status}): ${msg}`)
  }

  return res
}

// ─── Transcription ───────────────────────────────────────────────────────────

/**
 * Sends an audio Blob to Groq Whisper and returns the transcript string.
 * Accepts webm, ogg, mp4, wav, etc.
 */
export async function transcribeAudio(audioBlob, apiKey, model = 'whisper-large-v3') {
  // Determine a sensible filename extension from the blob MIME type
  const ext = audioBlob.type.includes('ogg')
    ? 'ogg'
    : audioBlob.type.includes('mp4')
    ? 'mp4'
    : audioBlob.type.includes('wav')
    ? 'wav'
    : 'webm'

  const form = new FormData()
  form.append('file', audioBlob, `audio.${ext}`)
  form.append('model', model)
  form.append('response_format', 'text')
  form.append('language', 'en')

  const res = await groqFetch('/audio/transcriptions', apiKey, {
    method: 'POST',
    body: form,
  })

  const text = await res.text()
  return text.trim()
}

// ─── Suggestions ─────────────────────────────────────────────────────────────

/**
 * Calls the LLM with the suggestion prompt and returns an array of
 * { type, title, preview } objects.
 */
export async function getSuggestions(recentTranscript, fullTranscript, settings, apiKey) {
  const prompt = settings.suggestionPrompt
    .replace('{recentTranscript}', recentTranscript)
    .replace('{fullTranscript}', fullTranscript)

  const res = await groqFetch('/chat/completions', apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.suggestionModel,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.65,
    }),
  })

  const data = await res.json()
  const raw = data.choices?.[0]?.message?.content ?? '[]'

  // Strip potential markdown fences the model might add despite instructions
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim()

  try {
    const parsed = JSON.parse(cleaned)
    // Validate shape and return up to 3
    return parsed
      .filter(s => s && typeof s.title === 'string' && typeof s.preview === 'string')
      .slice(0, 3)
  } catch (err) {
    console.error('[getSuggestions] JSON parse failed:', raw)
    return []
  }
}

// ─── Expanded answer (streaming) ────────────────────────────────────────────

/**
 * Returns a raw fetch Response with a streaming body.
 * Callers iterate over SSE lines themselves.
 */
export async function getExpandedAnswer(suggestion, transcript, settings, apiKey) {
  const prompt = settings.expandedAnswerPrompt
    .replace('{type}', suggestion.type)
    .replace('{title}', suggestion.title)
    .replace('{preview}', suggestion.preview)
    .replace('{transcript}', transcript.slice(-settings.contextWindowChat))

  return groqFetch('/chat/completions', apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.chatModel,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 2000,
      temperature: 0.4,
      stream: true,
    }),
  })
}

// ─── Chat completion (streaming) ────────────────────────────────────────────

/**
 * Multi-turn chat with full transcript injected into system prompt.
 * Returns a streaming fetch Response.
 */
export async function getChatCompletion(messages, transcript, settings, apiKey) {
  const systemContent = settings.chatPrompt
    .replace('{transcript}', transcript.slice(-settings.contextWindowChat))

  return groqFetch('/chat/completions', apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: settings.chatModel,
      messages: [
        { role: 'system', content: systemContent },
        ...messages,
      ],
      max_tokens: 2000,
      temperature: 0.4,
      stream: true,
    }),
  })
}

// ─── SSE stream reader helper ────────────────────────────────────────────────

/**
 * Reads a streaming Groq response and calls onDelta(text) for each token.
 * Returns the full accumulated string when done.
 */
export async function readStream(response, onDelta) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let full = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    const chunk = decoder.decode(value, { stream: true })
    for (const line of chunk.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data: ')) continue
      const payload = trimmed.slice(6)
      if (payload === '[DONE]') continue

      try {
        const parsed = JSON.parse(payload)
        const delta = parsed.choices?.[0]?.delta?.content ?? ''
        if (delta) {
          full += delta
          onDelta(full)
        }
      } catch { /* malformed line — skip */ }
    }
  }

  return full
}
