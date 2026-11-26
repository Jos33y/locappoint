import { useEffect, useReducer, useRef, useState } from 'react'

// callfix1: the room as React state, read from RealtimeKit's own events. Who is in, what each has on,
// who is speaking, and how good each connection is. Nothing here sends anything.

// RealtimeKit scores a connection from 0 to 10. Under 4 is weak, under 7 is fair.
export const quality = (score) => (score == null ? 'good' : score < 4 ? 'poor' : score < 7 ? 'fair' : 'good')

export const useRoom = (meeting) => {
    const [, bump] = useReducer((n) => n + 1, 0)
    const [speaker, setSpeaker] = useState(null)
    const [scores, setScores] = useState({})
    const quiet = useRef(null)

    useEffect(() => {
        if (!meeting) return undefined
        const self = meeting.self
        const joined = meeting.participants.joined
        const selfEvents = ['audioUpdate', 'videoUpdate', 'screenShareUpdate', 'roomJoined']
        const mapEvents = ['participantJoined', 'participantLeft', 'audioUpdate', 'videoUpdate', 'screenShareUpdate', 'participantsUpdate']
        selfEvents.forEach((e) => self.on(e, bump))
        mapEvents.forEach((e) => joined.on(e, bump))

        // The ring stays a moment after someone stops, so it does not flicker between words.
        const onSpeaker = ({ peerId }) => {
            setSpeaker(peerId)
            clearTimeout(quiet.current)
            quiet.current = setTimeout(() => setSpeaker(null), 1800)
        }
        const onScore = ({ participantId, score, kind, isScreenshare }) => {
            if (isScreenshare) return
            setScores((s) => ({ ...s, [`${participantId}:${kind}`]: score }))
        }
        const onSelfScore = ({ score, kind, isScreenshare }) => {
            if (isScreenshare) return
            setScores((s) => ({ ...s, [`self:${kind}`]: score }))
        }
        meeting.participants.on('activeSpeaker', onSpeaker)
        meeting.participants.on('mediaScoreUpdate', onScore)
        self.on('mediaScoreUpdate', onSelfScore)
        return () => {
            selfEvents.forEach((e) => self.off(e, bump))
            mapEvents.forEach((e) => joined.off(e, bump))
            meeting.participants.off('activeSpeaker', onSpeaker)
            meeting.participants.off('mediaScoreUpdate', onScore)
            self.off('mediaScoreUpdate', onSelfScore)
            clearTimeout(quiet.current)
        }
    }, [meeting])

    if (!meeting) return null
    const self = meeting.self
    const others = meeting.participants.joined.toArray()
    // A connection is as good as its worst part: audio when there is no video.
    const worst = (id) => {
        const v = scores[`${id}:video`]
        const a = scores[`${id}:audio`]
        const known = [v, a].filter((x) => x != null)
        return known.length ? Math.min(...known) : null
    }
    return {
        self: {
            id: self.id,
            name: self.name,
            audio: self.audioEnabled,
            video: self.videoEnabled,
            sharing: self.screenShareEnabled,
            quality: quality(worst('self')),
        },
        others: others.map((p) => ({
            id: p.id,
            name: p.name,
            audio: p.audioEnabled,
            video: p.videoEnabled,
            sharing: p.screenShareEnabled,
            participant: p,
            quality: quality(worst(p.id)),
        })),
        speaker,
    }
}
