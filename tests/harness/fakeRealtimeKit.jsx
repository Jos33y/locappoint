// callfix1: a stand-in for Cloudflare RealtimeKit, so the call stage can be opened and tested with no
// network. A camera is a canvas stream: a soft lit figure on a dark room, so screenshots read as video.
// ?room= sets the scene: alone, two (default), camoff, share (they share), meshare, poor, mepoor.
// window.__rtk gives tests the meeting: speak(id), join(), leave(), score(id, n).
import { useCallback, useState } from 'react'

const params = () => new URLSearchParams(window.location.search)

class Emitter {
    constructor() { this.handlers = {} }
    on(e, f) { (this.handlers[e] = this.handlers[e] || new Set()).add(f); return this }
    off(e, f) { this.handlers[e]?.delete(f); return this }
    emit(e, ...a) { [...(this.handlers[e] || [])].forEach((f) => f(...a)) }
}

// A canvas painted as a person in a room: a warm wall, a lamp's light, a head and shoulders.
const cameraStream = (tone, w = 1280, h = 720) => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')
    let t = 0
    const paint = () => {
        t += 1
        const wall = g.createLinearGradient(0, 0, w, h)
        wall.addColorStop(0, tone[0]); wall.addColorStop(1, tone[1])
        g.fillStyle = wall; g.fillRect(0, 0, w, h)
        const lamp = g.createRadialGradient(w * 0.78, h * 0.2, 10, w * 0.78, h * 0.2, w * 0.5)
        lamp.addColorStop(0, 'rgba(255,220,170,0.35)'); lamp.addColorStop(1, 'rgba(255,220,170,0)')
        g.fillStyle = lamp; g.fillRect(0, 0, w, h)
        const sway = Math.sin(t / 30) * 6
        g.fillStyle = tone[2]
        g.beginPath(); g.ellipse(w / 2 + sway, h * 1.02, w * 0.26, h * 0.36, 0, Math.PI, 0); g.fill()
        g.fillStyle = tone[3]
        g.beginPath(); g.ellipse(w / 2 + sway, h * 0.44, h * 0.15, h * 0.19, 0, 0, Math.PI * 2); g.fill()
        g.fillStyle = tone[4]
        g.beginPath(); g.ellipse(w / 2 + sway, h * 0.32, h * 0.16, h * 0.1, 0, Math.PI, 0); g.fill()
    }
    paint()
    setInterval(paint, 66)
    return c.captureStream(15)
}

const screenStream = () => {
    const c = document.createElement('canvas')
    c.width = 1600; c.height = 1000
    const g = c.getContext('2d')
    g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, 1600, 1000)
    g.fillStyle = '#0b1530'; g.fillRect(0, 0, 1600, 64)
    g.fillStyle = '#ffffff'; g.fillRect(80, 120, 900, 760)
    g.fillStyle = '#d7dbe3'
    for (let i = 0; i < 9; i += 1) g.fillRect(120, 170 + i * 70, i % 3 === 2 ? 520 : 800, 22)
    g.fillStyle = '#2d7ff0'; g.fillRect(1040, 120, 480, 300)
    g.fillStyle = '#e89a3e'; g.fillRect(1040, 460, 480, 180)
    return c.captureStream(5)
}

const tones = {
    them: ['#3a2f2a', '#1d1a1f', '#5b3b33', '#8a5a44', '#2a1d18'],
    me: ['#2b3442', '#161b24', '#33465e', '#c49a7c', '#3b2a22'],
    third: ['#2f3a2e', '#171c17', '#3f5a48', '#a77b5e', '#1f1712'],
}

const streams = {}
const streamFor = (key) => (streams[key] = streams[key] || cameraStream(tones[key] || tones.them))

const attach = (key, on) => (el) => {
    if (!el) return
    el.srcObject = on() ? streamFor(key) : null
    el.play?.().catch(() => {})
}

class Person extends Emitter {
    constructor(id, name, key, { video = true, audio = true } = {}) {
        super()
        Object.assign(this, { id, name, key, videoEnabled: video, audioEnabled: audio, screenShareEnabled: false, screenShareTracks: {} })
    }
    registerVideoElement(el) { attach(this.key, () => this.videoEnabled)(el) }
    deregisterVideoElement(el) { if (el) el.srcObject = null }
}

const devices = {
    audio: [{ deviceId: 'mic1', kind: 'audioinput', label: 'MacBook Pro Microphone' }, { deviceId: 'mic2', kind: 'audioinput', label: 'AirPods Pro' }],
    video: [{ deviceId: 'cam1', kind: 'videoinput', label: 'FaceTime HD Camera (04f2:b6ab)' }, { deviceId: 'cam2', kind: 'videoinput', label: 'Studio Display Camera' }],
    speaker: [{ deviceId: 'spk1', kind: 'audiooutput', label: 'MacBook Pro Speakers' }, { deviceId: 'spk2', kind: 'audiooutput', label: 'AirPods Pro' }],
}

const makeMeeting = ({ defaults = {} }) => {
    const scene = params().get('room') || 'two'
    const self = new Person('self', 'Ana Silva', 'me', { video: defaults.video !== false, audio: defaults.audio !== false })
    self.current = { audio: devices.audio[0], video: devices.video[0], speaker: devices.speaker[0] }
    self.enableAudio = async () => { self.audioEnabled = true; self.emit('audioUpdate', { audioEnabled: true }) }
    self.disableAudio = async () => { self.audioEnabled = false; self.emit('audioUpdate', { audioEnabled: false }) }
    self.enableVideo = async () => { self.videoEnabled = true; self.emit('videoUpdate', { videoEnabled: true }) }
    self.disableVideo = async () => { self.videoEnabled = false; self.emit('videoUpdate', { videoEnabled: false }) }
    self.enableScreenShare = async () => { self.screenShareEnabled = true; self.screenShareTracks = { video: screenStream().getVideoTracks()[0] }; self.emit('screenShareUpdate', {}) }
    self.disableScreenShare = async () => { self.screenShareEnabled = false; self.screenShareTracks = {}; self.emit('screenShareUpdate', {}) }
    self.getAudioDevices = async () => devices.audio
    self.getVideoDevices = async () => devices.video
    self.getSpeakerDevices = async () => devices.speaker
    self.getAllDevices = async () => [...devices.audio, ...devices.video, ...devices.speaker]
    self.getCurrentDevices = () => self.current
    self.getDeviceById = async (id, kind) => devices[kind]?.find((d) => d.deviceId === id)
    self.setDevice = async (d) => {
        const kind = d.kind === 'audioinput' ? 'audio' : d.kind === 'videoinput' ? 'video' : 'speaker'
        self.current = { ...self.current, [kind]: d }
        window.__rtk.devices.push(d.deviceId)
    }

    const joined = new Emitter()
    const people = new Map()
    joined.toArray = () => [...people.values()]
    joined.get = (id) => people.get(id)
    const participants = new Emitter()
    participants.joined = joined

    const add = (p) => { people.set(p.id, p); joined.emit('participantJoined', p) }
    // Like the real SDK: init only readies the room. Nobody is seen, and roomJoined never fires,
    // until meeting.join() is called (callfix2). ?joinfail=N fails the first N joins.
    let fails = Number(params().get('joinfail') || 0)
    const enterRoom = () => {
        if (scene !== 'alone') add(new Person('p1', 'Lawrence Philip', 'them', { video: scene !== 'camoff', audio: scene !== 'camoff' }))
        if (scene === 'share') {
            const p = people.get('p1')
            p.screenShareEnabled = true
            p.screenShareTracks = { video: screenStream().getVideoTracks()[0] }
        }
        if (scene === 'meshare') self.enableScreenShare()
        self.roomJoined = true
        self.emit('roomJoined')
        if (scene === 'poor') window.__rtk.score('p1', 2)
        if (scene === 'mepoor') window.__rtk.score('self', 2)
        if (params().get('speak')) window.__rtk.speak(params().get('speak'))
    }

    const meeting = {
        self,
        participants,
        join: async () => {
            window.__rtk.joins += 1
            await new Promise((r) => setTimeout(r, 50))
            if (fails > 0) { fails -= 1; throw new Error('Could not join') }
            enterRoom()
        },
        leave: async () => { self.emit('roomLeft', { state: 'left' }) },
    }
    window.__rtk = {
        meeting,
        devices: [],
        joins: 0,
        speak: (id) => participants.emit('activeSpeaker', { peerId: id, volume: 80 }),
        join: () => add(new Person('p2', 'Ruth Okafor', 'third')),
        leave: (id) => { const p = people.get(id); people.delete(id); joined.emit('participantLeft', p) },
        score: (id, score) => (id === 'self'
            ? self.emit('mediaScoreUpdate', { kind: 'video', isScreenshare: false, score })
            : participants.emit('mediaScoreUpdate', { participantId: id, kind: 'video', isScreenshare: false, score })),
    }
    return meeting
}

export const useRealtimeKitClient = () => {
    const [meeting, setMeeting] = useState(null)
    const init = useCallback((opts) => { setTimeout(() => setMeeting(makeMeeting(opts)), params().get('roomslow') === '1' ? 1e9 : 120) }, [])
    return [meeting, init]
}

export const RealtimeKitProvider = ({ value, fallback = null, children }) => (value ? children : fallback)
export const RtkParticipantsAudio = () => null
export const provideRtkDesignSystem = () => {}
export const RtkDebugger = () => (
    <div className="fake-rtk-debugger" style={{ padding: 16, color: 'var(--lc-ink-2)', fontSize: 14 }}>
        <p>Network: good</p><p>Audio: good</p><p>Video: good</p><p>Screen share: off</p>
    </div>
)
export const RtkMeeting = () => null
