// onboard1: address suggestions through our own server, not from every browser to the provider. One
// place to keep answers (here, and in Cloudflare's cache in front of the site), to set fair limits, and
// to switch provider. Today the provider is Photon (OpenStreetMap data, free, by komoot).
// GET /api/address?q=Rua%20dos%20Anjos%2042&country=PT&near=Lisboa
// Answer: { results: [{ line, full, lat, lng }] }, at most 5, inside the country asked for.

const PROVIDER = process.env.ADDRESS_PROVIDER_URL || 'https://photon.komoot.io/api/'
const KEEP_MS = 24 * 3600 * 1000
const MAX_KEPT = 5000
const kept = new Map()

const lineOne = (p) => (p.street ? [p.street, p.housenumber].filter(Boolean).join(' ') : p.name || '')
const lineTwo = (p) => [p.postcode, p.city || p.town || p.village || p.locality].filter(Boolean).join(' ')

// What a person typed, cleaned: letters, numbers, spaces and common address marks, 4 to 120 characters.
export const cleanQuery = (raw) => String(raw || '').replace(/[^\p{L}\p{N}\s,.'/º°-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
const cleanCountry = (raw) => (/^[A-Z]{2}$/.test(String(raw || '').toUpperCase()) ? String(raw).toUpperCase() : '')
const cleanNear = (raw) => cleanQuery(raw).slice(0, 60)

export const shape = (features, country) => {
    const seen = new Set()
    const out = []
    for (const f of features || []) {
        const p = f?.properties || {}
        if (country && String(p.countrycode || '').toUpperCase() !== country) continue
        const line = lineOne(p)
        if (!line) continue
        const full = [line, lineTwo(p)].filter(Boolean).join(', ')
        if (seen.has(full)) continue
        seen.add(full)
        const [lng, lat] = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : []
        out.push({ line, full, lat: Number.isFinite(lat) ? Number(lat.toFixed(6)) : null, lng: Number.isFinite(lng) ? Number(lng.toFixed(6)) : null })
        if (out.length === 5) break
    }
    return out
}

export const lookUp = async ({ q, country, near }, fetcher = fetch) => {
    const query = cleanQuery(q)
    const cc = cleanCountry(country)
    if (query.length < 4) return { results: [] }
    const key = `${cc}|${cleanNear(near).toLowerCase()}|${query.toLowerCase()}`
    const hit = kept.get(key)
    if (hit && hit.until > Date.now()) return hit.answer
    const text = [query, cleanNear(near)].filter(Boolean).join(', ')
    const res = await fetcher(`${PROVIDER}?q=${encodeURIComponent(text)}&limit=10&lang=en`, { headers: { 'User-Agent': 'LocAppoint (hello@locappoint.com)' }, signal: AbortSignal.timeout(4000) })
    if (!res.ok) throw new Error(`Address provider ${res.status}`)
    const data = await res.json()
    const answer = { results: shape(data.features, cc) }
    if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value)
    kept.set(key, { until: Date.now() + KEEP_MS, answer })
    return answer
}
