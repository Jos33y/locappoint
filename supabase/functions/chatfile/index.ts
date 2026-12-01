// chatfile (call2): files in the booking chat, doc 37.
// - start: keep a place for a file (the database checks who, the limits and the name) and hand back a
//   one-time upload address for the private chat-files bucket.
// - check: the file is uploaded. Claude reads it (all its text, whether it is fit to share, whether it
//   shows a way to reach someone); our own contact rules decide on the text (chat_file_decide, the same
//   chat_has_contact as typed messages). A file that passes arrives in the chat. One that does not is
//   deleted at once, and only the sender is told why.
// - open: a short-lived address to view one file, for someone who may still read it.
// - list: a booking's files, for a guest invited to the call, while the call is open.
// - tidy: the daily job (x-notify-secret) deletes files that are due.
// Who may do what is decided by the database (chat_file_who); this only talks to Claude and storage.
//
// Deploy: npx supabase functions deploy chatfile (verify_jwt = false in config.toml: the tidy job comes by secret)
// Secrets: ANTHROPIC_API_KEY (already set), NOTIFY_SECRET (already set), optionally CHATFILE_MODEL.
// Without the key no file is sent: nothing reaches the other side unchecked.

import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const KEY = Deno.env.get('ANTHROPIC_API_KEY') || ''
const MODEL = Deno.env.get('CHATFILE_MODEL') || Deno.env.get('GALLERY_MODEL') || 'claude-haiku-5-5'
const SECRET = Deno.env.get('NOTIFY_SECRET') || ''
const BUCKET = 'chat-files'
const IMAGE_LIMIT = 5 * 1024 * 1024
const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOKEN = /^[A-Za-z0-9_-]{32,128}$/

class Said extends Error {
    status: number
    constructor(status: number, message: string) { super(message); this.status = status }
}

const rpc = async (name: string, args: Record<string, unknown>) => {
    const { data, error } = await db.rpc(name, args)
    if (error) {
        // Our own words from the database (limits, names) go to the person as they are.
        if (error.code === 'P0001') throw new Said(400, error.message)
        throw new Error(`${name}: ${error.message}`)
    }
    return data
}

const base64 = (bytes: Uint8Array) => {
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(s)
}

// What the person sees when their file is not sent. Never which rule, never the text found.
export const HELD: Record<string, string> = {
    contact: 'This file has contact details, so LocAppoint did not send it.',
    unsafe: 'This file can\'t be shared in the chat, so LocAppoint did not send it.',
    unchecked: 'LocAppoint could not check this file, so it did not send it. Try a clearer photo or a smaller PDF.',
    closed: 'The chat closed before this file was checked, so it was not sent.',
}

const SYSTEM = 'You check files that a client and a local business (barbers, hair braiders, nail, lash and makeup studios, tailors, tutors, coaches, cleaners and the like) share in the private chat of one booking. Answer with one JSON object and nothing else.'
const ASK = `Look at this file and answer with JSON in exactly this shape:
{"text": "...", "safe": "yes", "contact": false, "note": ""}
- text: the text you can read in it, exactly as written, including headers, footers, signatures, stamps, watermarks, signs and handwriting. For a long document, every line that could be a phone number, an email, a web address, a social media handle or a street address, then as much of the rest as fits. Empty if there is none.
- safe: "no" if it shows nudity, sexual content, graphic violence or injury, a weapon pointed at someone, drugs, or hate symbols; "unsure" if you cannot tell; otherwise "yes". Hair, skin, nails, makeup, clothes, homes, food, receipts, plans, forms, schoolwork and reference photos are normal and are "yes".
- contact: true if it shows any way to reach a person or business outside this booking: a phone number, an email, a social media handle or name, a website, or a QR code. Otherwise false.
- note: a few words on why, when safe is not "yes" or contact is true. Otherwise empty.`

type Check = { safe: string, text: string, contact: boolean, note: string }

const look = async (bytes: Uint8Array, mime: string): Promise<Check> => {
    const file = mime === 'application/pdf'
        ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64(bytes) } }
        : { type: 'image', source: { type: 'base64', media_type: mime, data: base64(bytes) } }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: MODEL, max_tokens: 2000, system: SYSTEM, messages: [{ role: 'user', content: [file, { type: 'text', text: ASK }] }] }),
    })
    const json: any = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${String(json?.error?.message || '').slice(0, 200)}`)
    const said = String((json.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n'))
    const found = said.match(/\{[\s\S]*\}/)
    try {
        const parsed = JSON.parse(found ? found[0] : said)
        const safe = ['yes', 'no', 'unsure'].includes(parsed.safe) ? parsed.safe : 'unsure'
        return { safe, text: String(parsed.text || '').slice(0, 8000), contact: parsed.contact === true, note: String(parsed.note || '').slice(0, 200) }
    } catch {
        return { safe: 'unsure', text: '', contact: false, note: 'The check gave no clear answer' }
    }
}

const remove = async (paths: string[]) => {
    if (!paths.length) return
    const { error } = await db.storage.from(BUCKET).remove(paths)
    if (error) throw new Error(`remove: ${error.message}`)
}

// Who is asking: a signed-in person, a client's manage link, or a call guest's link.
const whoIs = async (req: Request, input: any) => {
    const token = typeof input.token === 'string' && TOKEN.test(input.token) ? input.token : null
    const id = typeof input.appointment_id === 'string' && UUID.test(input.appointment_id) ? input.appointment_id : null
    let userId: string | null = null
    if (!token) {
        const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
        const { data } = jwt ? await db.auth.getUser(jwt).catch(() => ({ data: null as any })) : { data: null as any }
        userId = data?.user?.id || null
        if (!userId) throw new Said(401, 'Sign in again to share files')
        if (!id) throw new Said(400, 'We could not find this booking')
    }
    const who = await rpc('chat_file_who', { p_appointment: id, p_token: token, p_user: userId })
    if (who?.error === 'not_found') throw new Said(404, 'We could not find this booking')
    if (who?.error === 'not_yours') throw new Said(403, 'This chat belongs to another booking')
    return { ...who, user_id: userId }
}

const fileOf = async (who: any, fileId: unknown) => {
    if (typeof fileId !== 'string' || !UUID.test(fileId)) throw new Said(400, 'We could not find that file')
    const f = await rpc('chat_file_get', { p_file: fileId })
    if (!f || f.appointment_id !== who.appointment_id) throw new Said(404, 'We could not find that file')
    return f
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    if (req.method !== 'POST') return reply(405, { error: 'Use POST' })
    try {
        const input = await req.json().catch(() => ({}))
        const action = String(input.action || '')

        if (action === 'tidy') {
            if (!SECRET || req.headers.get('x-notify-secret') !== SECRET) return reply(401, { error: 'Not allowed' })
            let total = 0
            for (let round = 0; round < 10; round += 1) {
                const due: { id: string, path: string }[] = await rpc('chat_files_due', { p_limit: 200 })
                if (!due?.length) break
                await remove(due.map((d) => d.path).filter(Boolean))
                total += await rpc('chat_files_gone', { p_ids: due.map((d) => d.id) })
            }
            return reply(200, { deleted: total })
        }

        const who = await whoIs(req, input)

        if (action === 'start') {
            if (!who.may_add) throw new Said(403, 'This chat is closed, so files can no longer be added')
            const mime = String(input.mime || '')
            if (!MIMES.includes(mime)) throw new Said(400, 'Send a PDF or a photo (JPG, PNG or WebP)')
            const placed = await rpc('chat_file_start', {
                p_appointment: who.appointment_id, p_side: who.side, p_user: who.user_id, p_sender: who.name,
                p_name: String(input.name || ''), p_mime: mime, p_size: Math.round(Number(input.size) || 0),
            })
            const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(placed.path)
            if (error || !data) throw new Error(`upload address: ${error?.message || 'none'}`)
            return reply(200, { file_id: placed.id, name: placed.name, path: placed.path, upload_token: data.token })
        }

        if (action === 'check') {
            const f = await fileOf(who, input.file_id)
            if (f.side !== who.side || (who.user_id && f.sender_user && f.sender_user !== who.user_id)) throw new Said(403, 'Only the sender can send this file')
            const ready = await rpc('chat_file_uploaded', { p_file: f.id })
            if (ready?.error === 'not_uploaded') throw new Said(409, 'The file did not finish uploading. Try again.')
            if (ready?.error === 'too_big') {
                await remove([f.path]); await rpc('chat_files_gone', { p_ids: [f.id] })
                throw new Said(400, 'Files can be up to 10 MB')
            }
            if (ready?.state === 'sent') return reply(200, { state: 'sent', message_id: ready.message_id })
            if (ready?.state !== 'checking') return reply(200, { state: ready?.state, reason: ready?.reason, said: HELD[ready?.reason] || null })
            let seen: Check = { safe: 'unsure', text: '', contact: false, note: 'Automatic check is off' }
            if (KEY) {
                const { data, error } = await db.storage.from(BUCKET).download(f.path)
                if (error || !data) throw new Error(`download ${f.id}: ${error?.message || 'missing'}`)
                const bytes = new Uint8Array(await data.arrayBuffer())
                seen = f.mime !== 'application/pdf' && bytes.length > IMAGE_LIMIT
                    ? { safe: 'unsure', text: '', contact: false, note: 'Image too large to check' }
                    : await look(bytes, f.mime).catch((err) => ({ safe: 'unsure', text: '', contact: false, note: String(err?.message || err).slice(0, 180) }))
            }
            const decided = await rpc('chat_file_decide', { p_file: f.id, p_safe: seen.safe, p_text: seen.text, p_hint: seen.contact, p_note: seen.note })
            if (decided?.state === 'held') {
                await remove([f.path]).then(() => rpc('chat_files_gone', { p_ids: [f.id] })).catch((err) => console.error('chatfile held remove:', err?.message || err))
                return reply(200, { state: 'held', reason: decided.reason, said: HELD[decided.reason] || HELD.unchecked })
            }
            return reply(200, { state: 'sent', message: decided.message })
        }

        if (action === 'open') {
            if (!who.may_read) throw new Said(410, who.side === 'guest' ? 'Files can be opened while the call is on' : 'This file has been deleted. Files are kept for 90 days after the booking.')
            const f = await fileOf(who, input.file_id)
            if (f.state !== 'sent') throw new Said(410, 'This file has been deleted. Files are kept for 90 days after the booking.')
            const { data, error } = await db.storage.from(BUCKET).createSignedUrl(f.path, 300, input.download ? { download: f.name } : undefined)
            if (error || !data) throw new Error(`open ${f.id}: ${error?.message || 'none'}`)
            return reply(200, { url: data.signedUrl, name: f.name, mime: f.mime })
        }

        if (action === 'list') {
            if (!who.may_read) return reply(200, { files: [], open: false })
            return reply(200, { files: await rpc('chat_files_list', { p_appointment: who.appointment_id }), open: true })
        }

        return reply(400, { error: 'Unknown action' })
    } catch (err) {
        if (err instanceof Said) return reply(err.status, { error: err.message })
        console.error('chatfile failed:', err instanceof Error ? err.message : err)
        return reply(502, { error: 'We could not handle the file just now. Try again in a minute.' })
    }
})
