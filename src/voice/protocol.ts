// What the page and the voice worker say to each other.

export const MODEL = {
    id: 'onnx-community/Kokoro-82M-v1.0-ONNX',
    // the 8-bit model: the smallest download that still sounds right
    dtype: 'q8',
    // about how much is downloaded the first time, in megabytes
    megabytes: 90,
} as const

// The voice, and how fast it speaks. The ready-made sentences of the lessons are recorded with
// the same two, so a lesson sounds the same whether it is played or made.
export const VOICE = 'af_heart'
export const SPEED = 1

export type WorkerRequest =
    | { type: 'load' }
    | { type: 'say', id: number, text: string, voice: string, speed: number }

export type WorkerReply =
    | { type: 'progress', loaded: number, total: number }
    | { type: 'ready' }
    | { type: 'failed', message: string }
    | { type: 'said', id: number, samples: Float32Array, rate: number }
    | { type: 'unsaid', id: number, message: string }
