type AnswerFeedbackKind = "correct" | "wrong"

export const ANSWER_FEEDBACK_SOUND_STORAGE_KEY = "qs-answer-feedback-sound-enabled"

let audioContextRef: AudioContext | null = null
let lastPlayAtMs = 0

const MIN_PLAY_GAP_MS = 90

const getAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null

  const AudioContextCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext

  if (!AudioContextCtor) return null
  if (!audioContextRef) {
    audioContextRef = new AudioContextCtor()
  }
  return audioContextRef
}

const scheduleTone = (
  ctx: AudioContext,
  startAt: number,
  frequency: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "sine",
) => {
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()

  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, startAt)

  gain.gain.setValueAtTime(0.0001, startAt)
  gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec)

  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(startAt)
  oscillator.stop(startAt + durationSec + 0.02)
}

export const getAnswerFeedbackSoundEnabled = (): boolean => {
  if (typeof window === "undefined") return true
  const raw = window.localStorage.getItem(ANSWER_FEEDBACK_SOUND_STORAGE_KEY)
  if (raw === null) return true
  return raw !== "0" && raw !== "false"
}

export const setAnswerFeedbackSoundEnabled = (enabled: boolean) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ANSWER_FEEDBACK_SOUND_STORAGE_KEY, enabled ? "1" : "0")
}

const playCorrectPattern = (ctx: AudioContext) => {
  const base = ctx.currentTime + 0.01

  // Soft positive chime.
  scheduleTone(ctx, base, 659.25, 0.1, 0.03, "sine")
  scheduleTone(ctx, base + 0.08, 783.99, 0.12, 0.027, "triangle")
  scheduleTone(ctx, base + 0.16, 987.77, 0.14, 0.024, "sine")
}

const playWrongPattern = (ctx: AudioContext) => {
  const base = ctx.currentTime + 0.01

  // Soft descending "oops" tone, still audible.
  scheduleTone(ctx, base, 523.25, 0.09, 0.04, "triangle")
  scheduleTone(ctx, base + 0.07, 415.3, 0.12, 0.042, "sine")
  scheduleTone(ctx, base + 0.14, 329.63, 0.14, 0.034, "triangle")
}

export const playAnswerFeedbackSound = (kind: AnswerFeedbackKind) => {
  if (!getAnswerFeedbackSoundEnabled()) return

  const nowMs = Date.now()
  if (nowMs - lastPlayAtMs < MIN_PLAY_GAP_MS) return
  lastPlayAtMs = nowMs

  try {
    const ctx = getAudioContext()
    if (!ctx) return

    if (ctx.state === "suspended") {
      void ctx.resume()
    }

    if (kind === "correct") {
      playCorrectPattern(ctx)
      return
    }
    playWrongPattern(ctx)
  } catch {
    // Best-effort UX enhancement only.
  }
}
