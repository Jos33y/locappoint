// What each page tells search engines and link previews (WhatsApp, Instagram, Google).
// Pure functions: the server fetches the data, this decides the words. Tests call it directly.

import { categoryKey, categoryLabel } from '../src/constants/categories.js'
import { countryAlone, countryLabel, currencyOf } from '../src/constants/countries.js'
import { CITY_PAGES, placeOf } from '../src/constants/places.js'

export const ORIGIN = 'https://locappoint.com'
const DEFAULT_IMAGE = `${ORIGIN}/og-image.png`
const SITE = 'LocAppoint'

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clip = (text, n) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim()
    if (t.length <= n) return t
    const cut = t.slice(0, n - 1)
    return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20)).replace(/[,.;:]$/, '')}…`
}
// JSON inside a script tag: "<" escaped so a business description can never close the tag.
const ldJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c')

// home2 (doc 43): one intent per page. The front page is for both sides; each side has its own page.
const HOME = {
    title: 'Book appointments with local businesses | LocAppoint',
    description: 'Find a local business near you, see its open times and book in a minute, with no account. Businesses take bookings without the messages.',
}

// Public pages that are not a business.
export const PAGES = {
    '/': HOME,
    '/explore': { title: 'Explore free times near you in Portugal and Nigeria | LocAppoint', description: 'See prices, open times and reviews at local businesses, and book online in a minute, with no account.' },
    '/for-business': { title: 'Booking software with no cut of your new clients | LocAppoint for business', description: 'Your own booking page and link, open times clients can book, reminders that cut no-shows, and clients who book while you work. No monthly fee, and no cut of your new clients.' },
    '/pricing': { title: 'Pricing | LocAppoint', description: 'Free during the beta, with no subscription and no card. New clients cost nothing extra. Later, a small fee applies only to bookings clients pay online.' },
    '/app': { title: 'Get the LocAppoint app for Android', description: 'Your bookings, your calendar and your reminders, one tap away. Free to download, on the same account as the website.' },
    '/contact': { title: 'Contact LocAppoint', description: 'Questions, help with a booking, or a business that wants to join. Write to us and a person replies.' },
    '/partnership': { title: 'Partner with LocAppoint', description: 'Bring LocAppoint to the businesses you work with in Portugal and Nigeria.' },
    '/privacy': { title: 'Privacy Policy | LocAppoint', description: 'What LocAppoint collects, why, how long we keep it, and how to get it deleted.' },
    '/terms': { title: 'Terms of Service | LocAppoint', description: 'The terms for booking with, and taking bookings on, LocAppoint.' },
    '/legal/notice': { title: 'Legal notice | LocAppoint', description: 'The company behind LocAppoint and how to reach it.' },
    '/legal/cookies': { title: 'Cookies | LocAppoint', description: 'The few cookies and storage items LocAppoint uses, and why.' },
    '/legal/dpa': { title: 'Data Processing Agreement | LocAppoint', description: 'How LocAppoint processes client data on behalf of the businesses that use it.' },
    '/legal/subprocessors': { title: 'Subprocessors | LocAppoint', description: 'The services LocAppoint relies on to run, and what each one handles.' },
    '/legal/ranking': { title: 'How businesses are ranked | LocAppoint', description: 'How LocAppoint orders businesses in search and lists.' },
    '/legal/delete-account': { title: 'Delete your LocAppoint account', description: 'How to delete your account or your WhatsApp messages, from the app, the website or by email.' },
}

// Signed-in screens and one-off links: never in search results.
const PRIVATE = ['/portal', '/client', '/admin', '/auth', '/b/', '/me', '/join/', '/team/', '/forgot-password', '/reset-password', '/waitlist']
// Single-segment paths the app owns, so they are never looked up as a business.
export const RESERVED = new Set(['', 'about', 'blog', 'guides', 'help', 'businesses', 'explore', 'for-business', 'pricing', 'app', 'contact', 'partnership', 'privacy', 'terms', 'legal', 'admin', 'auth', 'me', 'forgot-password', 'reset-password', 'waitlist', 'portal', 'client', 'join', 'team', 'b', 'robots.txt', 'sitemap.xml', 'favicon.ico', 'geo', 'porto', 'lisbon', 'lisboa', 'lagos'])

export const isPrivate = (path) => PRIVATE.some((p) => path === p.replace(/\/$/, '') || path.startsWith(p.endsWith('/') ? p : `${p}/`))

// "femtos-barbearia" from "/femtos-barbearia", or null when the path cannot be a business page.
export const slugOf = (path) => {
    const m = /^\/([a-z0-9][a-z0-9-]{1,62})\/?$/i.exec(path)
    return m && !RESERVED.has(m[1].toLowerCase()) ? m[1].toLowerCase() : null
}

const SCHEMA_TYPE = {
    barbershop: 'HairSalon', hair_salon: 'HairSalon', braids: 'HairSalon', nails: 'NailSalon', beauty_salon: 'BeautySalon',
    lashes_brows: 'BeautySalon', skincare: 'BeautySalon', hair_removal: 'BeautySalon', makeup: 'BeautySalon', tanning: 'TanningSalon',
    tattoo: 'TattooParlor', massage: 'DaySpa', spa: 'DaySpa', dentist: 'Dentist', medical_clinic: 'MedicalClinic', physio: 'MedicalClinic',
    gym: 'ExerciseGym', yoga: 'ExerciseGym', pilates: 'ExerciseGym', personal_trainer: 'ExerciseGym', martial_arts: 'SportsActivityLocation',
    dance: 'SportsActivityLocation', vet: 'VeterinaryCare', driving_school: 'DrivingSchool', car_wash: 'AutoWash', mechanic: 'AutoRepair',
    tyres: 'AutoRepair', electrician: 'Electrician', plumber: 'Plumber', accountant: 'AccountingService', lawyer: 'LegalService', notary: 'Notary',
    real_estate: 'RealEstateAgent', photographer: 'ProfessionalService', cleaning: 'HomeAndConstructionBusiness',
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// The business's own hours, or every team member's when the business has none of its own.
const openingHours = (hours = []) => {
    const own = hours.filter((h) => !h.staff_id)
    const rows = (own.length ? own : hours).filter((h) => h.is_active !== false)
    const seen = new Set()
    return rows
        .map((h) => ({ day: DAYS[h.day_of_week], opens: String(h.start_time).slice(0, 5), closes: String(h.end_time).slice(0, 5) }))
        .filter((h) => h.day && !seen.has(`${h.day}${h.opens}${h.closes}`) && seen.add(`${h.day}${h.opens}${h.closes}`))
        .map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${h.day}`, opens: h.opens, closes: h.closes }))
}

// onboard1: a business has a door clients come to unless every service happens at the client's place
// or online. Services without modes (older rows) count as at the business.
export const hasDoor = (services = []) => {
    const real = services.filter((s) => !s.is_addon)
    return real.length === 0 || real.some((s) => !Array.isArray(s.modes) || s.modes.length === 0 || s.modes.includes('at_business'))
}

export const businessMeta = (b, { services = [], hours = [], rating = null, index = null } = {}) => {
    const url = `${ORIGIN}/${b.slug}`
    const kind = categoryLabel(b.category, b.category_detail)
    // africa1: a business that joined with its country alone is placed by the country.
    const town = b.city || (countryAlone(b.country) ? countryLabel(b.country) : '')
    const place = [b.neighbourhood, town].filter(Boolean).join(', ')
    const title = clip(`${b.business_name}${town ? `, ${town}` : ''}: book online | ${SITE}`, 70)
    const lead = [kind, place && `in ${place}`].filter(Boolean).join(' ')
    const pitch = `See prices, open times and reviews, and book ${b.business_name} online in seconds.`
    const description = clip(b.description || (lead ? `${lead}. ${pitch}` : pitch), 158)
    const image = b.banner_url || b.logo_url || DEFAULT_IMAGE
    const currency = b.currency || currencyOf(b.country)
    const ld = {
        '@context': 'https://schema.org',
        '@type': SCHEMA_TYPE[categoryKey(b.category)] || 'LocalBusiness',
        '@id': `${url}#business`,
        name: b.business_name,
        url,
        description: clip(b.description || description, 300),
        image: [b.banner_url, b.logo_url].filter(Boolean),
        // onboard1: no telephone (contact goes through LocAppoint), and the street only for a business
        // clients come to; one that only goes to clients' places keeps its street private.
        ...(b.address || b.city || b.country ? { address: { '@type': 'PostalAddress', ...(b.address && hasDoor(services) ? { streetAddress: b.address } : {}), ...(b.city ? { addressLocality: b.city } : {}), ...(b.country ? { addressCountry: b.country } : {}) } } : {}),
        ...(openingHours(hours).length ? { openingHoursSpecification: openingHours(hours) } : {}),
        ...(rating && Number(rating.count) > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Number(rating.average), reviewCount: Number(rating.count), bestRating: 5, worstRating: 1 } } : {}),
        ...(services.length ? {
            makesOffer: services.filter((s) => !s.is_addon).slice(0, 20).map((s) => ({
                '@type': 'Offer',
                itemOffered: { '@type': 'Service', name: s.service_name },
                ...(s.price !== null && s.price !== undefined && s.price !== '' ? { price: Number(s.price), priceCurrency: currency } : {}),
            })),
        } : {}),
        potentialAction: { '@type': 'ReserveAction', target: { '@type': 'EntryPoint', urlTemplate: url, actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] } },
    }
    if (!ld.image.length) delete ld.image
    // city1: where the business sits, once its city page (and its trade's) is published.
    const at = index && !b.is_demo && !b.is_review ? placeOf(index, b) : null
    const trail = at ? crumbList([['LocAppoint', '/'], [at.city.name, at.city.path], ...(at.category ? [[at.category.name, at.category.path]] : []), [b.business_name, `/${b.slug}`]]) : null
    return { title, description, image, url, type: 'business.business', noindex: Boolean(b.is_demo || b.is_review), ld: trail ? [ld, trail] : ld }
}

const crumbList = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ORIGIN}${p}` })),
})

// ---------- city1: city and trade pages ----------

const placeWhere = (b) => [b.neighbourhood && !/\d/.test(b.neighbourhood) && b.neighbourhood.length <= 40 ? b.neighbourhood : null, b.city].filter(Boolean).join(', ')

// The words, the list and the data for /lagos or /lagos/barbers. `found` is placePage(path), `index` is
// placeIndex(rows). Unpublished pages still open for people, but stay out of search.
export const placeMeta = (found, index, content = {}) => {
    const { city, category, key } = found
    const at = index?.[city.market]
    const here = category ? at?.categories[key] : at
    const published = Boolean(here?.published)
    const list = here?.businesses || []
    const words = category || city
    const url = `${ORIGIN}${found.path}`
    const trail = [['LocAppoint', '/'], [city.name, city.path], ...(category ? [[category.title, found.path]] : [])]
    const ld = [
        {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: words.title,
            description: words.description,
            url,
            mainEntity: {
                '@type': 'ItemList',
                numberOfItems: list.length,
                itemListElement: list.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${ORIGIN}/${b.slug}`, name: b.business_name })),
            },
        },
        crumbList(trail),
        ...(!category && city.faq.length ? [{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: city.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
        }] : []),
    ]
    const trades = !category && at ? Object.entries(city.categories).filter(([k]) => at.categories[k]?.published) : []
    const others = CITY_PAGES.filter((c) => c !== city && index?.[c.market]?.published)
    const read = (category?.read || [])
    const html = [
        '<main class="lc-static-post">',
        `<p>${trail.slice(0, -1).map(([n, p]) => `<a href="${p}">${esc(n)}</a>`).join(' / ')}</p>`,
        `<h1>${esc(words.title)}</h1>`,
        `<p>${esc(words.lede)}</p>`,
        `<h2>Taking bookings in ${esc(city.name)}</h2>`,
        `<p>${list.length === 1 ? '1 place' : `${list.length} places`}</p>`,
        '<ul>',
        ...list.map((b) => `<li><a href="/${esc(b.slug)}">${esc(b.business_name)}</a>: ${esc(categoryLabel(b.category, b.category_detail))}${placeWhere(b) ? `, ${esc(placeWhere(b))}` : ''}</li>`),
        '</ul>',
        ...(trades.length ? ['<h2>By trade</h2>', '<ul>', ...trades.map(([k, c]) => `<li><a href="${at.categories[k].path}">${esc(c.title)}</a> (${at.categories[k].count})</li>`), '</ul>'] : []),
        ...(category ? ['<h2>Good to know</h2>', '<ul>', ...category.points.map((x) => `<li>${esc(x)}</li>`), '</ul>'] : []),
        ...(!category ? ['<h2>Areas</h2>', `<p>${city.areas.map(esc).join(', ')}</p>`, '<h2>Questions people ask</h2>', ...city.faq.flatMap(([q, a]) => [`<h3>${esc(q)}</h3>`, `<p>${esc(a)}</p>`])] : []),
        '<h2>For businesses</h2>',
        `<p>${esc(words.owner)}</p>`,
        '<ul>',
        '<li><a href="/for-business">Get your booking page</a></li>',
        '<li><a href="/guides/set-up-your-booking-page">Set up your booking page</a></li>',
        '<li><a href="/guides/share-your-booking-link">Share your booking link and QR poster</a></li>',
        ...read.filter((s) => content[`/blog/${s}`]).map((s) => `<li><a href="/blog/${esc(s)}">${esc(content[`/blog/${s}`].title.replace(/ \| LocAppoint$/, ''))}</a></li>`),
        '</ul>',
        ...(category ? [`<p><a href="${city.path}">Everything in ${esc(city.name)}</a></p>`] : []),
        ...(others.length ? ['<h2>Other cities</h2>', '<ul>', ...others.map((c) => `<li><a href="${c.path}">${esc(c.name)}</a></li>`), '</ul>'] : []),
        '</main>',
    ].join('\n')
    return {
        meta: { title: `${words.seoTitle} | ${SITE}`, description: words.description, image: DEFAULT_IMAGE, url, type: 'website', noindex: !published, ld },
        html,
        published,
    }
}

// The company behind the site, as registered: Meta and Google check the legal name is on the site.
const LEGAL = { name: 'Locappoint Technologies Ltd', rc: 'RC 9267124', address: 'No. 3, Military Road, Enugu, Enugu State, Nigeria', email: 'hello@locappoint.com' }

const ORG_LD = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE,
    legalName: LEGAL.name,
    email: LEGAL.email,
    address: { '@type': 'PostalAddress', streetAddress: 'No. 3, Military Road', addressLocality: 'Enugu', addressRegion: 'Enugu State', addressCountry: 'NG' },
    url: ORIGIN,
    logo: `${ORIGIN}/brand/loca-app-icon.svg`,
    sameAs: [
        'https://www.facebook.com/profile.php?id=61583886238494',
        'https://instagram.com/locappoint',
        'https://twitter.com/locappoint',
        'https://linkedin.com/company/locappoint',
        'https://youtube.com/@locappoint',
        'https://tiktok.com/@locappoint_',
    ],
}

// home2: the site search points at Explore, and the owner's page says what the product is.
const LD = {
    '/': [ORG_LD, {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE,
        url: ORIGIN,
        potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${ORIGIN}/explore?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
    }],
    '/for-business': [{
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: `${SITE} for business`,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web, Android',
        url: `${ORIGIN}/for-business`,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR', description: 'Free during the beta. No subscription.' },
        publisher: { '@type': 'Organization', name: SITE, url: ORIGIN },
    }],
}

// Meta for a non-business path; null means "not one of ours" (the app redirects it home).
export const pageMeta = (path) => {
    const clean = path.length > 1 ? path.replace(/\/+$/, '') : '/'
    if (isPrivate(clean)) return { title: SITE, description: HOME.description, image: DEFAULT_IMAGE, url: `${ORIGIN}${clean}`, noindex: true }
    const page = PAGES[clean]
    if (!page) return null
    return {
        ...page,
        image: DEFAULT_IMAGE,
        url: `${ORIGIN}${clean}`,
        ld: LD[clean] || null,
    }
}

// content1: a blog page from dist/content.json (scripts/content-html.mjs); null when it is not one.
export const contentMeta = (path, content = {}) => {
    const clean = path.length > 1 ? path.replace(/\/+$/, '') : '/'
    const page = content[clean]
    if (!page) return null
    return {
        title: page.title,
        description: page.description,
        image: page.image || DEFAULT_IMAGE,
        // content1b: a post's own card is drawn at the standard 1200 by 630.
        imageWide: Boolean(page.image),
        url: `${ORIGIN}${clean}`,
        type: page.type || 'website',
        ld: page.ld || null,
        article: page.article || null,
        alternate: page.alternate || null,
    }
}

export const notFoundMeta = (path) => ({ title: `Page not found | ${SITE}`, description: HOME.description, image: DEFAULT_IMAGE, url: `${ORIGIN}${path}`, noindex: true })

export const headTags = (m) => [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}">`,
    `<meta name="robots" content="${m.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">`,
    `<link rel="canonical" href="${esc(m.url)}">`,
    // content1: the plain Markdown copy of a post, for AI tools.
    ...(m.alternate ? [`<link rel="alternate" type="text/markdown" href="${esc(m.alternate)}">`] : []),
    `<meta property="og:type" content="${esc(m.type || 'website')}">`,
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.description)}">`,
    `<meta property="og:url" content="${esc(m.url)}">`,
    `<meta property="og:image" content="${esc(m.image)}">`,
    ...(m.image === DEFAULT_IMAGE || m.imageWide ? ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">'] : []),
    '<meta property="og:locale" content="en_GB">',
    ...(m.article ? [
        `<meta property="article:published_time" content="${esc(m.article.published)}">`,
        `<meta property="article:modified_time" content="${esc(m.article.modified)}">`,
        `<meta property="article:author" content="${esc(m.article.author)}">`,
        `<meta name="author" content="${esc(m.article.author)}">`,
    ] : []),
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@locappoint">',
    `<meta name="twitter:title" content="${esc(m.title)}">`,
    `<meta name="twitter:description" content="${esc(m.description)}">`,
    `<meta name="twitter:image" content="${esc(m.image)}">`,
    ...[].concat(m.ld || []).map((d) => `<script type="application/ld+json">${ldJson(d)}</script>`),
].map((t) => `  ${t}`).join('\n')

// The legal name also sits in the page itself, for checkers that read the HTML without running the app.
const LEGAL_LINE = `<noscript>LocAppoint is operated by ${LEGAL.name} (${LEGAL.rc}), ${LEGAL.address}. Contact: ${LEGAL.email}.</noscript>`

export const injectHead = (html, m) => html
    .replace(/<!-- seo:start[\s\S]*?<!-- seo:end -->/, `<!-- seo -->\n${headTags(m)}\n  <!-- /seo -->`)
    .replace(/<div id="root"><\/div>(?!\s*<noscript>Loc[Aa]ppoint is operated)/, `<div id="root"></div>\n  ${LEGAL_LINE}`)

// The legal pages' own words inside the page (dist/legal.json, written at build), for checkers that
// read the HTML without running the app. The app replaces them as soon as it starts.
export const withLegalText = (html, text) => (text
    ? html.replace('<div id="root"></div>', `<div id="root">${text}</div>`)
    : html)

// Cloudflare's guess at the visitor's country (CF-IPCountry): two capital letters, or null when it is
// unknown (XX), Tor (T1) or missing.
export const visitorCountry = (headers = {}) => {
    const code = String(headers['cf-ipcountry'] || '').trim().toUpperCase()
    return /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : null
}

export const robotsTxt = (host) => {
    if (/^status\./.test(host)) return 'User-agent: *\nDisallow: /\n'
    if (/^waitlist\./.test(host)) return 'User-agent: *\nAllow: /\n'
    return [
        'User-agent: *',
        'Allow: /',
        ...PRIVATE.map((p) => `Disallow: ${p}`),
        '',
        `Sitemap: ${ORIGIN}/sitemap.xml`,
        // content1: a map of the site for AI tools (llmstxt.org).
        `# For AI tools: ${ORIGIN}/llms.txt`,
        '',
    ].join('\n')
}

export const sitemapXml = (businesses = [], content = {}, places = []) => {
    const urls = [
        ['/', '1.0', 'weekly'],
        ['/explore', '0.9', 'daily'],
        ['/for-business', '0.9', 'weekly'],
        ['/pricing', '0.7', 'monthly'],
        ['/app', '0.7', 'monthly'],
        // city1: the city and trade pages that are published (three or more live businesses).
        ...places.map((p) => [p, p.split('/').length > 2 ? '0.7' : '0.8', 'daily']),
        // content1: the blog and every post, with the day its figures were last checked.
        ...Object.entries(content).map(([p, c]) => [p, p === '/blog' ? '0.7' : '0.6', p === '/blog' ? 'weekly' : 'monthly', c.modified]),
        ...businesses.filter((b) => b.slug && !b.is_demo).map((b) => [`/${b.slug}`, '0.8', 'weekly']),
        ['/contact', '0.4', 'yearly'],
        ['/partnership', '0.4', 'yearly'],
        ...Object.keys(PAGES).filter((p) => p === '/privacy' || p === '/terms' || p.startsWith('/legal/')).map((p) => [p, '0.2', 'yearly']),
    ]
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(([p, priority, freq, mod]) => `  <url><loc>${esc(`${ORIGIN}${p}`)}</loc>${mod ? `<lastmod>${esc(mod)}</lastmod>` : ''}<changefreq>${freq}</changefreq><priority>${priority}</priority></url>`),
        '</urlset>',
        '',
    ].join('\n')
}
