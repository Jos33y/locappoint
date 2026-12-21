// Serves the built site (dist/) on Coolify. Same files as before, plus what a static host cannot do:
// each page arrives with its own title, description, link preview and structured data,
// /sitemap.xml lists every live business, and old hosts get a real 301.
// No dependencies: Node's own http, fs and zlib. Start with `npm start`.

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { businessMeta, contentMeta, injectHead, notFoundMeta, pageMeta, placeMeta, robotsTxt, sitemapXml, slugOf, visitorCountry, withLegalText } from './seo.mjs'
import { placeIndex, placePage, publishedPaths } from '../src/constants/places.js'
import { loadManifest, preloadTags, withPreload } from './preload.mjs'
import { lookUp } from './address.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.resolve(process.env.DIST_DIR || path.join(here, '..', 'dist'))
const PORT = Number(process.env.PORT) || 80
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const APEX = 'locappoint.com'

const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
    '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.otf': 'font/otf', '.ttf': 'font/ttf',
    '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
    '.apk': 'application/vnd.android.package-archive', '.md': 'text/markdown; charset=utf-8',
}
const COMPRESS = /^(text\/|application\/(json|javascript|manifest\+json|xml)|image\/svg)/

const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')

// The legal pages as plain HTML, from the build (scripts/legal-html.mjs). Missing: the pages still work, without it.
const LEGAL_TEXT = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(DIST, 'legal.json'), 'utf8')) } catch { return {} }
})()
if (!Object.keys(LEGAL_TEXT).length) console.warn('dist/legal.json is missing: legal pages go out without their text for checkers')

// content1: the blog pages, their words and structured data, from the build (scripts/content-html.mjs).
const CONTENT = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(DIST, 'content.json'), 'utf8')) } catch { return {} }
})()
if (!Object.keys(CONTENT).length) console.warn('dist/content.json is missing: the blog goes out without its text for crawlers')

// Read once at start: which files each landing screen needs, and the Supabase host to warm up early.
const manifest = loadManifest(DIST)
const PRELOAD = Object.fromEntries(['home', 'businesses', 'business', 'forBusiness', 'pricing'].map((kind) => [kind, preloadTags(manifest, kind, SUPABASE_URL)]))

// ---------- Business data, cached so a busy page costs Supabase one call every few minutes ----------

const cache = new Map()
const cached = async (key, ttl, load) => {
    const hit = cache.get(key)
    if (hit && hit.until > Date.now()) return hit.value
    const value = await load()
    cache.set(key, { value, until: Date.now() + ttl })
    if (cache.size > 2000) cache.delete(cache.keys().next().value)
    return value
}

const rest = async (query) => {
    if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Supabase is not configured for the server')
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
        signal: AbortSignal.timeout(2500),
    })
    if (!res.ok) throw new Error(`Supabase ${res.status}`)
    return res.json()
}

// onboard1: no phone or WhatsApp here: they are never shown to clients, and a page's data is public.
const FIELDS = 'id,business_name,slug,category,category_detail,city,neighbourhood,country,currency,market,description,address,logo_url,banner_url,is_demo,is_review'

const loadBusiness = (slug) => cached(`b:${slug}`, 5 * 60_000, async () => {
    const [b] = await rest(`businesses?select=${FIELDS}&slug=eq.${encodeURIComponent(slug)}&is_active=eq.true&limit=1`)
    if (!b) return { missing: true }
    const [services, hours, ratings] = await Promise.all([
        rest(`services?select=service_name,price,is_addon,modes&business_id=eq.${b.id}&is_active=eq.true&order=sort_order,service_name`).catch(() => []),
        rest(`availability?select=staff_id,day_of_week,start_time,end_time,is_active&business_id=eq.${b.id}&is_active=eq.true`).catch(() => []),
        rest('rpc/business_ratings').catch(() => []),
    ])
    return { business: b, services, hours, rating: ratings.find((r) => r.business_id === b.id) || null }
})

const loadAll = () => cached('all', 60 * 60_000, () => rest('businesses?select=slug,is_demo&is_active=eq.true&is_review=eq.false&order=created_at'))

// city1: every live business with what a city or trade page needs, and which have a service someone can
// book on its own. Kept for ten minutes, so a new business reaches its city page soon after going live.
const loadIndex = () => cached('index', 10 * 60_000, async () => {
    const [rows, services] = await Promise.all([
        rest('businesses?select=id,slug,business_name,category,category_detail,market,neighbourhood,city,is_demo&is_active=eq.true&is_review=eq.false&order=created_at'),
        rest('services?select=business_id&is_active=eq.true&is_addon=not.is.true&duration_minutes=gt.0'),
    ])
    const bookable = new Set(services.map((s) => s.business_id))
    return placeIndex(rows.map((b) => ({ ...b, bookable: bookable.has(b.id) })))
})

// ---------- Responses ----------

const send = (req, res, status, type, body, headers = {}) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body)
    const accept = String(req.headers['accept-encoding'] || '')
    let out = buf
    const h = {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        Vary: 'Accept-Encoding',
        ...headers,
    }
    if (buf.length > 1024 && COMPRESS.test(type)) {
        if (/\bbr\b/.test(accept)) { out = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); h['Content-Encoding'] = 'br' }
        else if (/\bgzip\b/.test(accept)) { out = zlib.gzipSync(buf, { level: 6 }); h['Content-Encoding'] = 'gzip' }
    }
    h['Content-Length'] = out.length
    res.writeHead(status, h)
    res.end(req.method === 'HEAD' ? undefined : out)
}

// Built files never change under the same name, so they are compressed once and kept.
const fileCache = new Map()
const staticFile = (rel) => {
    const file = path.join(DIST, rel)
    if (!file.startsWith(DIST + path.sep)) return null
    if (fileCache.has(file)) return fileCache.get(file)
    let found = null
    try {
        const stat = fs.statSync(file)
        if (stat.isFile()) found = { body: fs.readFileSync(file), type: TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' }
    } catch { /* not a file */ }
    if (found && found.body.length < 5_000_000) fileCache.set(file, found)
    return found
}

// The route chunk each public page preloads (preload.mjs).
const KIND = { '/': 'home', '/explore': 'businesses', '/for-business': 'forBusiness', '/pricing': 'pricing' }

const page = async (pathname) => {
    const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/'
    const post = contentMeta(clean, CONTENT)
    if (post) return { status: 200, meta: post, cache: 'no-cache', kind: null, text: CONTENT[clean].html }
    // A blog address that is not a post is a real 404, so a typo never ranks.
    if (/^\/(blog|guides)(\/|$)/.test(clean)) return { status: 404, meta: notFoundMeta(pathname), cache: 'no-cache' }
    const meta = pageMeta(pathname)
    if (meta) return { status: 200, meta, cache: 'no-cache', kind: KIND[clean] || null }
    // city1: a city or a trade in it. A trade we have no page for is a real 404.
    const place = placePage(clean)
    if (place?.unknown) return { status: 404, meta: notFoundMeta(pathname), cache: 'no-cache' }
    if (place) {
        const index = await loadIndex().catch((err) => { console.error('City lookup failed:', err.message); return null })
        const made = placeMeta(place, index, CONTENT)
        return { status: 200, meta: made.meta, cache: index ? 'no-cache' : 'no-store', kind: 'businesses', text: index ? made.html : null }
    }
    const slug = slugOf(pathname)
    if (!slug) return { status: 200, meta: { ...pageMeta('/'), url: `https://${APEX}${pathname}`, noindex: true }, cache: 'no-cache' }
    try {
        const found = await loadBusiness(slug)
        if (found.missing) return { status: 404, meta: notFoundMeta(pathname), cache: 'no-cache' }
        const index = await loadIndex().catch(() => null)
        return { status: 200, meta: businessMeta(found.business, { ...found, index }), cache: 'no-cache', kind: 'business' }
    } catch (err) {
        console.error('Business lookup failed:', slug, err.message)
        return { status: 200, meta: { ...pageMeta('/'), url: `https://${APEX}/${slug}` }, cache: 'no-store', kind: 'business' }
    }
}

const handle = async (req, res) => {
    const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '')
    const url = new URL(req.url, 'http://local')
    let pathname
    try { pathname = decodeURIComponent(url.pathname) } catch { pathname = url.pathname }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, 'text/plain; charset=utf-8', 'Method not allowed', { Allow: 'GET, HEAD' })
    // docker1: for the container health check, before any host redirect.
    if (pathname === '/healthz') return send(req, res, 200, 'text/plain; charset=utf-8', 'ok', { 'Cache-Control': 'no-store' })

    // One address for search engines: www and app. move here for good.
    if (host === `www.${APEX}`) return send(req, res, 301, 'text/plain; charset=utf-8', '', { Location: `https://${APEX}${url.pathname}${url.search}` })
    if (host === `app.${APEX}`) return send(req, res, 301, 'text/plain; charset=utf-8', '', { Location: `https://${APEX}${url.pathname === '/' ? '/app' : url.pathname}${url.search}` })
    // The waitlist is closed: its address now goes to the beta sign-up for businesses.
    if (host.startsWith('waitlist.')) return send(req, res, 301, 'text/plain; charset=utf-8', '', { Location: `https://${APEX}/auth?tab=signup&as=business` })
    // home2: the client's search moved to /explore for good; the words searched come along.
    if (pathname === '/businesses' || pathname === '/businesses/') return send(req, res, 301, 'text/plain; charset=utf-8', '', { Location: `/explore${url.search}` })

    // The visitor's country from Cloudflare, for the search log (doc 35). Never cached: it is per visitor.
    // The app asks from its own origin, so any origin may read it; it carries nothing private.
    if (pathname === '/geo') return send(req, res, 200, 'application/json; charset=utf-8', JSON.stringify({ country: visitorCountry(req.headers) }), { 'Cache-Control': 'private, no-store', 'Access-Control-Allow-Origin': '*' })
    // onboard1: address suggestions for the business's address, through us and kept for a day. The apps ask
    // from their own origin, so any origin may read it; it carries only public map data.
    if (pathname === '/api/address') {
        try {
            const answer = await lookUp({ q: url.searchParams.get('q'), country: url.searchParams.get('country'), near: url.searchParams.get('near') })
            return send(req, res, 200, 'application/json; charset=utf-8', JSON.stringify(answer), { 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' })
        } catch (err) {
            console.error('Address lookup failed:', err.message)
            return send(req, res, 200, 'application/json; charset=utf-8', JSON.stringify({ results: [] }), { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
        }
    }
    if (pathname === '/robots.txt') return send(req, res, 200, 'text/plain; charset=utf-8', robotsTxt(host), { 'Cache-Control': 'public, max-age=3600' })
    if (pathname === '/sitemap.xml') {
        const all = await loadAll().catch((err) => { console.error('Sitemap lookup failed:', err.message); return [] })
        const index = await loadIndex().catch(() => null)
        return send(req, res, 200, 'application/xml; charset=utf-8', sitemapXml(all, CONTENT, index ? publishedPaths(index) : []), { 'Cache-Control': 'public, max-age=3600' })
    }

    // content1: an AI tool that asks for Markdown gets the post's Markdown copy at the page's own address.
    if (/^\/((blog|guides)\/[a-z0-9-]+|help|about)\/?$/.test(pathname) && /text\/markdown/.test(String(req.headers.accept || ''))) {
        const md = staticFile(`${pathname.replace(/^\/+|\/+$/g, '')}.md`)
        if (md) return send(req, res, 200, md.type, md.body, { 'Cache-Control': 'public, max-age=3600', Vary: 'Accept, Accept-Encoding' })
    }

    // The build manifest is for the server only.
    if (pathname.startsWith('/.vite/')) return send(req, res, 404, 'text/plain; charset=utf-8', 'Not found', { 'Cache-Control': 'no-store' })
    const file = pathname !== '/' && !pathname.endsWith('/') && staticFile(pathname.replace(/^\/+/, ''))
    if (file) {
        const immutable = pathname.startsWith('/assets/')
        // ring1 part 2: the notification script is checked on every visit, so a new one reaches browsers at once.
        const fresh = pathname === '/push-sw.js'
        return send(req, res, 200, file.type, file.body, { 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : fresh ? 'no-cache' : 'public, max-age=3600' })
    }
    // A missing file (an old chunk, a typo'd image) is a real 404, not the app.
    if (path.extname(pathname)) return send(req, res, 404, 'text/plain; charset=utf-8', 'Not found', { 'Cache-Control': 'no-store' })

    // The status site keeps the page as it is and stays out of search.
    if (host.startsWith('status.')) {
        return send(req, res, 200, 'text/html; charset=utf-8', template, { 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' })
    }

    const { status, meta, cache: cacheControl, kind, text } = await page(pathname)
    const legal = text || LEGAL_TEXT[pathname.replace(/\/+$/, '') || '/']
    return send(req, res, status, 'text/html; charset=utf-8', withPreload(withLegalText(injectHead(template, meta), legal), PRELOAD[kind]), {
        'Cache-Control': cacheControl,
        ...(meta.noindex ? { 'X-Robots-Tag': 'noindex' } : {}),
    })
}

http.createServer((req, res) => {
    handle(req, res).catch((err) => {
        console.error('Request failed:', req.url, err)
        if (!res.headersSent) send(req, res, 200, 'text/html; charset=utf-8', template, { 'Cache-Control': 'no-store' })
    })
}).listen(PORT, () => console.log(`LocAppoint web on :${PORT}, serving ${DIST}${SUPABASE_URL ? '' : ' (no Supabase: generic page details only)'}`))
