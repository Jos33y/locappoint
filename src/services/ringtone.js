// ring1: a soft ring made in the browser, no sound file: two short rounded notes, then quiet, every
// 3 seconds. Browsers only let a page play sound once the person has clicked or typed on it; until
// then the ring is silent and the card and the tab title still show.

let ctx = null
let unlocked = false

const context = () => {
    if (ctx) return ctx
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!Ctx) return null
    try { ctx = new Ctx() } catch { ctx = null }
    return ctx
}

// The first click or key anywhere opens the way for sound later.
export const listenForUnlock = () => {
    if (typeof window === 'undefined' || unlocked) return () => {}
    const unlock = () => {
        const c = context()
        if (c && c.state === 'suspended') c.resume().catch(() => {})
        unlocked = true
        window.removeEventListener('pointerdown', unlock, true)
        window.removeEventListener('keydown', unlock, true)
    }
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    return () => {
        window.removeEventListener('pointerdown', unlock, true)
        window.removeEventListener('keydown', unlock, true)
    }
}

const note = (c, freq, at, length = 0.22, level = 0.07) => {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(level, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(c.destination)
    osc.start(at)
    osc.stop(at + length + 0.05)
}

const phrase = (c) => {
    const t = c.currentTime + 0.02
    note(c, 659.25, t)
    note(c, 880, t + 0.2)
}

// Starts ringing; returns the stop. Silent when the browser does not allow sound yet.
export const startRingtone = () => {
    const c = context()
    if (!c) return () => {}
    if (c.state === 'suspended') c.resume().catch(() => {})
    const play = () => { if (c.state === 'running') phrase(c) }
    play()
    const timer = setInterval(play, 3000)
    return () => clearInterval(timer)
}
