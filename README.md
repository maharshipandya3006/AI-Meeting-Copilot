# TwinMind — Live Suggestions

A web app that listens to live audio, transcribes it in real-time, and surfaces contextually smart suggestions every 30 seconds while you're in a meeting.

---

## Quick start

```bash
npm install
npm run dev
# → http://localhost:3000
```

Open Settings → paste your [Groq API key](https://console.groq.com) → hit Record.

---

## Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | React 18 + Vite | Fast HMR, minimal boilerplate |
| Audio | `MediaRecorder` API | Native browser, no deps |
| Transcription | Groq Whisper Large V3 | Best OSS STT quality, very fast |
| LLM | Groq `llama-3.3-70b-versatile` | "GPT-OSS 120B" equivalent; fast inference |
| Streaming | Groq SSE | First-token latency <400 ms |
| Styling | Vanilla CSS variables | No build-time overhead, easy theming |

All API calls go directly from the browser to Groq — no backend required.

---

## Architecture

```
src/
├── components/
│   ├── TranscriptPanel.jsx   — mic button + scrolling transcript
│   ├── SuggestionsPanel.jsx  — batched suggestion cards
│   ├── ChatPanel.jsx         — streaming chat messages
│   └── SettingsModal.jsx     — API key + all editable settings
├── hooks/
│   └── useAudioRecorder.js   — MediaRecorder with 30 s chunk rotation
├── services/
│   └── groqApi.js            — Whisper, suggestions, streaming chat
└── utils/
    ├── constants.js          — default prompts & settings
    └── exportSession.js      — JSON export
```

---

## Prompt engineering strategy

### The core challenge
Meeting context changes fast. A suggestion that was gold 30 seconds ago is stale now. The model needs to understand **what is happening right now**, not just what was said.

### Solution: dual-window context

Every suggestion call passes two transcript windows:
- **Recent context** (last ~2 500 chars): the primary signal — what was literally just said
- **Full context** (last ~6 000 chars): background — who's talking, what the meeting is about

This lets the model be hyper-relevant to the current topic while still having enough background to give useful answers.

### Suggestion type routing

The prompt instructs the model to choose from 5 types:

| Type | When to use |
|---|---|
| `ANSWER` | Highest priority — someone just asked a direct question |
| `QUESTION` | A logical follow-up the participant should ask |
| `TALKING_POINT` | A relevant stat, insight, or counter-argument |
| `FACT_CHECK` | A specific claim was made that should be verified |
| `CLARIFY` | A term or concept that needs definition |

The model is told to produce a **diverse mix** — never 3 Questions or 3 Answers unless the context forces it.

### Preview = standalone value

The key UX insight: the suggestion card preview must be useful on its own, without clicking. This is enforced in the prompt:

> "preview MUST be 1–2 sentences of immediate standalone value. The user should benefit just from reading it."

Clicking the card fetches a deeper, structured answer with the full transcript as context.

### JSON-only output

Suggestions are returned as a JSON array. The prompt says:
> "Do NOT add markdown fences, preamble, or trailing text. Output only the JSON array."

The parser also strips any accidental fences as a safety net.

---

## Audio chunking

`useAudioRecorder` starts a **fresh `MediaRecorder` every 30 seconds**. This ensures each chunk is a complete, self-contained audio file with proper codec headers — Whisper will correctly transcribe even the first chunk of a session.

The alternative (collecting `ondataavailable` fragments from one long recording) produces valid audio only if you keep the codec context alive, which is error-prone across browsers.

---

## Tradeoffs

| Decision | Alternative | Why I chose this |
|---|---|---|
| Direct browser → Groq calls | Proxy server | No backend to deploy; Groq supports CORS |
| 30 s chunk + fresh recorder | Continuous recording with VAD | Simpler, no VAD dependency, every chunk is valid |
| `llama-3.3-70b-versatile` | Smaller model | Quality of suggestions is the #1 evaluation criterion |
| Streaming chat responses | Batch responses | Perceived latency is far lower; feels alive |
| localStorage for settings | URL params / env | No backend; user owns their key |
| No auth / no DB | Full persistence | Not required per spec; keeps stack minimal |

---

## Deploy to Vercel

```bash
npm run build
# Push to GitHub, connect repo in Vercel dashboard
# No environment variables needed — users paste their own key
```

Or one-click via Vercel CLI:
```bash
npx vercel --prod
```

---

## Export format

The Export button downloads a JSON file:

```json
{
  "metadata": { "exportedAt": "...", "transcriptChunks": 4, ... },
  "transcript": [ { "time": "14:32:05", "text": "..." } ],
  "suggestions": [
    {
      "time": "14:32:35",
      "suggestions": [ { "type": "ANSWER", "title": "...", "preview": "..." } ]
    }
  ],
  "chat": [ { "time": "...", "role": "user", "content": "..." } ]
}
```
