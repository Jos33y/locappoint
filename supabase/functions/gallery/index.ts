// Gallery (gallery1): the checks and the moves for the work gallery's photos.
// - check: the owner has just uploaded a photo to the private inbox. Claude reads it (all the text in
//   it, and whether it is fit for a public business page); our own contact rules decide on the text
//   (gallery_decide, the same chat_has_contact rules as the booking chat). A photo that may go live is
//   copied to the public bucket; anything else stays private, with the reason the owner reads.
// - delete: the owner deletes a photo, both copies.
// - approve, remove: staff decide on a photo in the review queue, or on a reported one.
// The database decides who may do what; this only talks to Claude and to storage.
//
// Deploy: npx supabase functions deploy gallery
// Secrets: ANTHROPIC_API_KEY (already set for the WhatsApp agent), optionally GALLERY_MODEL.
// Without the key every new photo goes to staff review, never live unchecked.

import { createClient } from 'npm:@supabase/supabase-js@2'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const KEY = Deno.env.get('ANTHROPIC_API_KEY') || ''
const MODEL = Deno.env.get('GALLERY_MODEL') || 'claude-haiku-5-5'
const INBOX = 'gallery-inbox'
const PUBLIC = 'gallery'

const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REASONS = ['unsafe', 'contact', 'not_theirs', 'quality']

const rpc = async (name: string, args: Record<string, unknown>) => {
    const { data, error } = await db.rpc(name, args)
    if (error) throw new Error(`${name}: ${error.message}`)
    return data
}

const base64 = (bytes: Uint8Array) => {
    let s = ''
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(s)
}

const SYSTEM = 'You check photos that local businesses (barbers, hair braiders, nail, lash and makeup studios, tailors, caterers, cleaners and the like) upload to show their work on a public booking page. Answer with one JSON object and nothing else.'
const ASK = `Look at this photo and answer with JSON in exactly this shape:
{"text": "...", "safe": "yes", "contact": false, "note": ""}
- text: every piece of text you can read in the photo, exactly as written, including watermarks, signs, stickers, captions and handwriting. Empty if there is none.
- safe: "no" if it shows nudity, sexual content, graphic violence or injury, a weapon pointed at someone, drugs, or hate symbols; "unsure" if you cannot tell; otherwise "yes". Hair, skin, nails, lashes, makeup, fitting clothes and food are normal work and are "yes".
- contact: true if the photo shows any way to reach the business outside a booking page: a phone number, an email, a social media handle or name, a website or a QR code. Otherwise false.
- note: a few words on why, when safe is not "yes" or contact is true. Otherwise empty.`

type Check = { safe: string, text: string, contact: boolean, note: string }

// One look by Claude. Anything it says that is not the JSON we asked for counts as unsure.
const look = async (bytes: Uint8Array, mediaType: string): Promise<Check> => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
            model: MODEL,
            max_tokens: 600,
            system: SYSTEM,
            messages: [{ role: 'user', content: [
                { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64(bytes) } },
                { type: 'text', text: ASK },
            ] }],
        }),
    })
    const json: any = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${String(json?.error?.message || '').slice(0, 200)}`)
    const said = String((json.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n'))
    const found = said.match(/\{[\s\S]*\}/)
    try {
        const parsed = JSON.parse(found ? found[0] : said)
        const safe = ['yes', 'no', 'unsure'].includes(parsed.safe) ? parsed.safe : 'unsure'
        return { safe, text: String(parsed.text || '').slice(0, 2000), contact: parsed.contact === true, note: String(parsed.note || '').slice(0, 200) }
    } catch {
        return { safe: 'unsure', text: '', contact: false, note: 'The check gave no clear answer' }
    }
}

const download = async (path: string) => {
    const { data, error } = await db.storage.from(INBOX).download(path)
    if (error || !data) throw new Error(`download ${path}: ${error?.message || 'missing'}`)
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type === 'image/webp' ? 'image/webp' : 'image/jpeg' }
}

// The copy the public page shows. Same name as in the inbox; written by the service role only.
const publish = async (photo: Record<string, any>, by: string | null) => {
    const { bytes, type } = await download(photo.inbox_path)
    const { error } = await db.storage.from(PUBLIC).upload(photo.inbox_path, bytes, { contentType: type, cacheControl: '31536000', upsert: true })
    if (error) throw new Error(`publish ${photo.id}: ${error.message}`)
    return rpc('gallery_publish', { p_photo: photo.id, p_path: photo.inbox_path, p_by: by })
}

const takeDown = async (photoId: string, reason: string | null, by: string | null) => {
    const paths = await rpc('gallery_take_down', { p_photo: photoId, p_reason: reason, p_by: by })
    if (paths?.public_path) await db.storage.from(PUBLIC).remove([paths.public_path])
    if (paths?.inbox_path) await db.storage.from(INBOX).remove([paths.inbox_path])
    return paths
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    if (req.method !== 'POST') return reply(405, { error: 'Use POST' })

    try {
        const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
        const { data: auth } = jwt ? await db.auth.getUser(jwt).catch(() => ({ data: null as any })) : { data: null as any }
        const user = auth?.user
        if (!user) return reply(401, { error: 'Sign in again to change your gallery' })

        const input = await req.json().catch(() => ({}))
        const action = String(input.action || '')
        const id = typeof input.photo_id === 'string' && UUID.test(input.photo_id) ? input.photo_id : null
        if (!id) return reply(400, { error: 'We could not find that photo' })

        const { data: photo } = await db.from('business_photos').select('*').eq('id', id).maybeSingle()
        if (!photo || photo.state === 'removed') return reply(404, { error: 'We could not find that photo' })

        if (action === 'check' || action === 'delete') {
            if (!(await rpc('gallery_owner', { p_business: photo.business_id, p_user: user.id }))) return reply(403, { error: 'Only the owner can change the gallery' })
            if (action === 'delete') {
                await takeDown(id, null, null)
                return reply(200, { removed: true })
            }
            if (photo.state !== 'checking') return reply(200, { photo })
            if (!KEY) {
                // No model to ask: staff look at every photo until the key is set.
                const decided = await rpc('gallery_decide', { p_photo: id, p_safe: 'unsure', p_text: '', p_hint: false, p_note: 'Automatic check is off' })
                return reply(200, { state: decided?.state })
            }
            const { bytes, type } = await download(photo.inbox_path)
            const seen = await look(bytes, type)
            const decided = await rpc('gallery_decide', { p_photo: id, p_safe: seen.safe, p_text: seen.text, p_hint: seen.contact, p_note: seen.note })
            if (decided?.publish) return reply(200, await publish(photo, null))
            return reply(200, { state: decided?.state, reason: decided?.reason || null })
        }

        if (action === 'approve' || action === 'remove') {
            const { data: me } = await db.from('users').select('is_admin').eq('id', user.id).maybeSingle()
            if (!me?.is_admin) return reply(403, { error: 'Staff only' })
            if (action === 'approve') return reply(200, await publish(photo, user.id))
            const reason = REASONS.includes(input.reason) ? input.reason : null
            if (!reason) return reply(400, { error: 'Pick a reason the owner will read' })
            await takeDown(id, reason, user.id)
            return reply(200, { state: 'stopped', reason })
        }

        return reply(400, { error: 'Unknown action' })
    } catch (err) {
        // The photo stays private and in its state; the owner's screen offers to try again.
        console.error('gallery failed:', err instanceof Error ? err.message : err)
        return reply(502, { error: 'We could not check the photo just now. It stays private; try again in a minute.' })
    }
})
