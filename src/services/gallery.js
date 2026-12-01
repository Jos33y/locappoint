import { supabase } from '../config/supabase'

// The work gallery (gallery1). Photos go to a private inbox, the gallery function checks them, and only
// a photo that may be shown is copied to the public bucket. The database decides who may do what.

const INBOX = 'gallery-inbox'
const PUBLIC = 'gallery'
const LONG_EDGE = 1600
const MAX_INPUT_BYTES = 25 * 1024 * 1024
export const GALLERY_MAX = 12

// What the owner reads about a photo that is not shown, by reason.
export const STOP_REASON = {
    contact: 'It has a phone number, an email or a social handle in it. Photos with contact details are not shown, so clients reach you through their booking.',
    unsafe: 'It looks unsafe for a booking page.',
    not_theirs: 'It does not look like your own work.',
    quality: 'It is too dark, blurred or small to show your work well.',
}

const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
    }))

const rpc = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw error
    return data
}

const readError = async (error) => {
    try {
        const body = await error?.context?.json?.()
        if (body?.error) return body.error
    } catch { /* not JSON */ }
    return 'We could not reach the gallery. Check your connection and try again.'
}

const ask = async (action, photoId, extra = {}) => {
    const { data, error } = await supabase.functions.invoke('gallery', { body: { action, photo_id: photoId, ...extra } })
    if (error) throw new Error(await readError(error))
    return data || {}
}

export const loadBitmap = async (file) => {
    if (typeof createImageBitmap === 'function') {
        try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* fall back */ }
    }
    const url = URL.createObjectURL(file)
    try {
        const img = new Image()
        img.decoding = 'async'
        img.src = url
        await img.decode()
        return img
    } finally {
        URL.revokeObjectURL(url)
    }
}

// Made smaller on the phone before it leaves: the long edge at most 1600 px, as a JPEG, so a Lagos
// upload on a slow line stays well under a megabyte and the check reads one known format.
export const prepareGalleryPhoto = async (file) => {
    if (!file || !file.type?.startsWith('image/')) throw new Error('Choose a photo, not another kind of file.')
    if (file.size > MAX_INPUT_BYTES) throw new Error('That photo is over 25 MB. Choose a smaller one.')
    let source
    try {
        source = await loadBitmap(file)
    } catch {
        throw new Error('That photo format is not supported here. Try a JPEG or PNG.')
    }
    const scale = Math.min(1, LONG_EDGE / Math.max(source.width, source.height))
    const width = Math.max(1, Math.round(source.width * scale))
    const height = Math.max(1, Math.round(source.height * scale))
    if (Math.min(width, height) < 320) {
        source.close?.()
        throw new Error('That photo is too small to show your work. Choose one at least 320 pixels on each side.')
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, width, height)
    source.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
    if (!blob) throw new Error('We could not read that photo. Try another.')
    return { blob, width, height, preview: URL.createObjectURL(blob) }
}

// The owner's gallery, with a picture address for each photo: the public copy once live, otherwise a
// short-lived link to the private inbox copy.
export const loadMyGallery = async (businessId) => {
    const data = await rpc('gallery_mine', { p_business: businessId })
    const photos = data?.photos || []
    const hidden = photos.filter((p) => !p.public_path).map((p) => p.inbox_path)
    let signed = {}
    if (hidden.length) {
        const { data: links } = await supabase.storage.from(INBOX).createSignedUrls(hidden, 3600)
        signed = Object.fromEntries((links || []).filter((l) => l?.signedUrl).map((l) => [l.path, l.signedUrl]))
    }
    return {
        max: data?.max || GALLERY_MAX,
        trusted: Boolean(data?.trusted),
        photos: photos.map((p) => ({ ...p, url: p.public_path ? publicPhotoUrl(p.public_path) : signed[p.inbox_path] || null })),
    }
}

// Upload to the inbox, register the photo, then ask for the check. The check is not awaited by the
// caller's screen: the photo shows as "Checking" until the gallery reloads.
export const addGalleryPhoto = async (businessId, prepared, serviceId) => {
    const id = uuid()
    const path = `${businessId}/${id}.jpg`
    const { error } = await supabase.storage.from(INBOX).upload(path, prepared.blob, { contentType: 'image/jpeg', upsert: false })
    if (error) throw new Error('The photo did not upload. Check your connection and try again.')
    const photo = await rpc('gallery_add', { p_business: businessId, p_id: id, p_service: serviceId || null, p_width: prepared.width, p_height: prepared.height })
    return photo
}

export const checkGalleryPhoto = (photoId) => ask('check', photoId)
export const deleteGalleryPhoto = (photoId) => ask('delete', photoId)
export const setPhotoService = (photoId, serviceId) => rpc('gallery_set_service', { p_photo: photoId, p_service: serviceId || null })
export const orderGallery = (businessId, ids) => rpc('gallery_order', { p_business: businessId, p_ids: ids })
export const askPhotoReview = (photoId) => rpc('gallery_ask_review', { p_photo: photoId })

export const publicPhotoUrl = (path) => supabase.storage.from(PUBLIC).getPublicUrl(path).data.publicUrl

// The public page: live photos only, in the owner's order. Never the check results.
export const loadPublicPhotos = async (businessId) => {
    const { data, error } = await supabase
        .from('business_photos')
        .select('id, service_id, public_path, width, height, sort_order')
        .eq('business_id', businessId)
        .eq('state', 'live')
        .order('sort_order')
    if (error) throw error
    return (data || []).filter((p) => p.public_path).map((p) => ({ ...p, url: publicPhotoUrl(p.public_path) }))
}

export const reportPhoto = (photoId, reason) => rpc('gallery_report', { p_photo: photoId, p_reason: reason })

// Staff.
export const loadAdminGallery = (view) => rpc('admin_gallery', { p_view: view })
export const keepReportedPhoto = (photoId) => rpc('admin_gallery_keep', { p_photo: photoId })
export const approvePhoto = (photoId) => ask('approve', photoId)
export const removePhoto = (photoId, reason) => ask('remove', photoId, { reason })
export const inboxLinks = async (paths) => {
    if (!paths.length) return {}
    const { data } = await supabase.storage.from(INBOX).createSignedUrls(paths, 3600)
    return Object.fromEntries((data || []).filter((l) => l?.signedUrl).map((l) => [l.path, l.signedUrl]))
}
