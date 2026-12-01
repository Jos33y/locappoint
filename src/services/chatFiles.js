import { supabase } from '../config/supabase'
import { loadBitmap } from './gallery'

// call2: files in the booking chat (doc 37). The chatfile function decides who may add or open a
// file and checks each one before the other side sees it; the page only picks, uploads and shows.

export const FILE_LIMITS = { bytes: 10 * 1024 * 1024, perMessage: 5, perBooking: 20 }
export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
export const FILE_ACCEPT = '.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif'
const LONG_EDGE = 2400

const readError = async (error) => {
    try {
        const body = await error?.context?.json?.()
        if (body?.error) return body.error
    } catch { /* not JSON */ }
    return 'We could not reach LocAppoint. Check your connection and try again.'
}

const ask = async (action, who, extra = {}) => {
    const { data, error } = await supabase.functions.invoke('chatfile', {
        body: { action, ...(who.token ? { token: who.token } : { appointment_id: who.appointmentId }), ...extra },
    })
    if (error) {
        const err = new Error(await readError(error))
        err.status = error?.context?.status || 0
        throw err
    }
    return data || {}
}

export const fileSize = (bytes) => {
    const n = Number(bytes) || 0
    if (n < 1024) return `${n} B`
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
    return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
}
export const isImage = (mime) => String(mime || '').startsWith('image/')

// A photo is sent as a JPEG with its long edge at most 2400 px: small on a slow line, sharp enough to
// read a document photographed on a desk, and one format the check reads well. A PDF goes as it is.
export const prepareFile = async (file) => {
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    if (pdf) {
        if (file.size > FILE_LIMITS.bytes) throw new Error(`${file.name} is over 10 MB.`)
        return { blob: file, name: file.name, mime: 'application/pdf' }
    }
    if (!String(file.type).startsWith('image/')) throw new Error(`${file.name} is not a PDF or a photo.`)
    let source
    try {
        source = await loadBitmap(file)
    } catch {
        throw new Error(`${file.name} is a photo format we can't read. Try a JPEG or PNG.`)
    }
    const scale = Math.min(1, LONG_EDGE / Math.max(source.width, source.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(source.width * scale))
    canvas.height = Math.max(1, Math.round(source.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    source.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
    if (!blob) throw new Error(`We could not read ${file.name}. Try another photo.`)
    if (blob.size > FILE_LIMITS.bytes) throw new Error(`${file.name} is over 10 MB.`)
    const name = `${String(file.name || 'Photo').replace(/\.[a-z0-9]{2,5}$/i, '')}.jpg`
    return { blob, name, mime: 'image/jpeg' }
}

// One file: a place is kept, the file uploads to it, then it is checked. The answer is the chat message
// (sent) or why it was not sent (held), which only the sender sees.
export const sendFile = async (who, prepared) => {
    const placed = await ask('start', who, { name: prepared.name, mime: prepared.mime, size: prepared.blob.size })
    const { error } = await supabase.storage.from('chat-files').uploadToSignedUrl(placed.path, placed.upload_token, prepared.blob, { contentType: prepared.mime })
    if (error) throw new Error('The file did not upload. Check your connection and try again.')
    return ask('check', who, { file_id: placed.file_id })
}

// A short-lived address to view a file; a photo's preview asks once and keeps it for a few minutes.
const opened = new Map()
export const openFile = async (who, fileId, { download = false } = {}) => {
    const key = `${fileId}:${download ? 'd' : 'v'}`
    const kept = opened.get(key)
    if (kept && kept.until > Date.now()) return kept.url
    const { url } = await ask('open', who, { file_id: fileId, ...(download ? { download: true } : {}) })
    opened.set(key, { url, until: Date.now() + 4 * 60000 })
    return url
}

// A call guest's list of the booking's files, while the call is on.
export const listFiles = (who) => ask('list', who)
