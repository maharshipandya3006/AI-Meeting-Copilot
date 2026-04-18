import { useState, useRef, useCallback, useEffect } from 'react'

/**
 * Records audio from the microphone in discrete chunks.
 *
 * Strategy: start a fresh MediaRecorder each interval so every chunk is
 * a self-contained, valid audio file (complete with codec headers).
 * This is the most reliable approach for Whisper ingestion.
 *
 * @param {object} options
 * @param {function} options.onAudioChunk  Called with each Blob chunk
 * @param {number}   options.chunkIntervalMs  Default 30 000 ms
 */
export function useAudioRecorder({ onAudioChunk, chunkIntervalMs = 30000 }) {
  const [isRecording, setIsRecording] = useState(false)
  const [error, setError] = useState(null)

  const streamRef       = useRef(null)
  const recorderRef     = useRef(null)
  const timerRef        = useRef(null)
  const isActiveRef     = useRef(false)
  const onChunkRef      = useRef(onAudioChunk)
  const intervalRef     = useRef(chunkIntervalMs)

  // Keep refs in sync without recreating callbacks
  useEffect(() => { onChunkRef.current = onAudioChunk }, [onAudioChunk])
  useEffect(() => { intervalRef.current = chunkIntervalMs }, [chunkIntervalMs])

  // Detect the best supported MIME type once
  const mimeType = (() => {
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg',
      'audio/mp4',
    ]
    return candidates.find(t => {
      try { return MediaRecorder.isTypeSupported(t) } catch { return false }
    }) ?? ''
  })()

  const stopCurrentRecorder = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
  }, [])

  const startChunk = useCallback(() => {
    if (!isActiveRef.current || !streamRef.current) return

    const chunks = []
    const options = mimeType ? { mimeType } : {}
    let recorder

    try {
      recorder = new MediaRecorder(streamRef.current, options)
    } catch {
      // Fallback: no options
      recorder = new MediaRecorder(streamRef.current)
    }

    recorderRef.current = recorder

    recorder.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data)
    }

    recorder.onstop = () => {
      if (!isActiveRef.current && chunks.length === 0) return
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
      // Only send chunks with meaningful audio content (>500 bytes)
      if (blob.size > 500) {
        onChunkRef.current(blob)
      }
    }

    recorder.onerror = (e) => {
      console.error('[AudioRecorder] MediaRecorder error:', e.error)
    }

    recorder.start()

    // Schedule next chunk rotation
    timerRef.current = setTimeout(() => {
      if (isActiveRef.current) {
        stopCurrentRecorder()
        startChunk()
      }
    }, intervalRef.current)
  }, [mimeType, stopCurrentRecorder])

  const startRecording = useCallback(async () => {
    if (isActiveRef.current) return
    setError(null)

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      })
    } catch (err) {
      const msg =
        err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow mic access and try again.'
          : err.name === 'NotFoundError'
          ? 'No microphone found. Please connect a mic and try again.'
          : `Microphone error: ${err.message}`
      setError(msg)
      return
    }

    streamRef.current = stream
    isActiveRef.current = true
    setIsRecording(true)
    startChunk()
  }, [startChunk])

  const stopRecording = useCallback(() => {
    isActiveRef.current = false

    clearTimeout(timerRef.current)
    timerRef.current = null

    stopCurrentRecorder()

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }

    setIsRecording(false)
  }, [stopCurrentRecorder])

  // Cleanup on unmount
  useEffect(() => () => stopRecording(), [stopRecording])

  return { isRecording, error, startRecording, stopRecording, mimeType }
}
