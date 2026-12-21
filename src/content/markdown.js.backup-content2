// content1: the blog's own small Markdown reader. One source for three readers: the page in the app,
// the plain HTML the server puts in the page for crawlers, and the .md copy AI tools read.
// Only what the posts use: front matter, ## and ### headings, paragraphs, lists, pipe tables,
// > quotes (messages to copy), **bold**, _italic_ and [links](url). Everything else is plain text.
// The posts are ours, but every character is escaped all the same.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// "Questions owners ask" -> "questions-owners-ask", for anchors.
export const slugify = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// Front matter between two --- lines: key: value pairs, one per line.
export const parseFront = (raw) => {
    const text = String(raw).replace(/\r\n/g, '\n')
    const m = /^---\n([\s\S]*?)\n---\n?/.exec(text)
    if (!m) return { meta: {}, body: text }
    const meta = {}
    for (const line of m[1].split('\n')) {
        const at = line.indexOf(':')
        if (at > 0) meta[line.slice(0, at).trim()] = line.slice(at + 1).trim()
    }
    return { meta, body: text.slice(m[0].length) }
}

const inline = (text) => {
    let out = esc(text)
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
        const url = href.replace(/&amp;/g, '&')
        const outside = /^https?:\/\//.test(url) && !/^https:\/\/locappoint\.com/.test(url)
        return `<a href="${esc(url)}"${outside ? ' rel="noopener" target="_blank"' : ''}>${label}</a>`
    })
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    out = out.replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:]|$)/g, '$1<em>$2</em>')
    return out
}

const row = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

// Markdown to HTML. Headings carry ids so a link can point at a section.
export const toHtml = (body) => {
    const lines = String(body).replace(/\r\n/g, '\n').split('\n')
    const out = []
    let i = 0
    while (i < lines.length) {
        const line = lines[i]
        if (!line.trim()) { i += 1; continue }
        const h = /^(#{2,3})\s+(.*)$/.exec(line)
        if (h) {
            const level = h[1].length
            out.push(`<h${level} id="${slugify(h[2])}">${inline(h[2])}</h${level}>`)
            i += 1
            continue
        }
        if (/^\|/.test(line) && lines[i + 1] && /^\|?\s*:?-{3,}/.test(lines[i + 1])) {
            const head = row(line)
            i += 2
            const rows = []
            while (i < lines.length && /^\|/.test(lines[i])) { rows.push(row(lines[i])); i += 1 }
            out.push(`<div class="lc-post__table"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, n) => (n === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`)
            continue
        }
        if (/^>\s?/.test(line)) {
            const quote = []
            while (i < lines.length && /^>\s?/.test(lines[i])) { quote.push(lines[i].replace(/^>\s?/, '')); i += 1 }
            // content1b: a message to copy, with its own Copy button (the page handles the tap).
            out.push(`<figure class="lc-msg"><figcaption class="lc-msg__label">Message to send</figcaption><blockquote>${quote.join('\n').split(/\n\s*\n/).map((p) => `<p>${inline(p.replace(/\n/g, ' '))}</p>`).join('')}</blockquote><button type="button" class="lc-msg__copy" data-copy>Copy</button></figure>`)
            continue
        }
        if (/^(-|\d+\.)\s+/.test(line)) {
            const ordered = /^\d+\./.test(line)
            const items = []
            while (i < lines.length && /^(-|\d+\.)\s+/.test(lines[i])) {
                let item = lines[i].replace(/^(-|\d+\.)\s+/, '')
                i += 1
                while (i < lines.length && /^\s{2,}\S/.test(lines[i])) { item += ` ${lines[i].trim()}`; i += 1 }
                items.push(`<li>${inline(item)}</li>`)
            }
            out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`)
            continue
        }
        const para = []
        while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|\||>|-\s|\d+\.\s)/.test(lines[i])) { para.push(lines[i].trim()); i += 1 }
        out.push(`<p>${inline(para.join(' '))}</p>`)
    }
    return out.join('\n')
}

// The questions under the "Questions ..." heading, for FAQPage structured data.
export const faqOf = (body) => {
    const lines = String(body).replace(/\r\n/g, '\n').split('\n')
    const start = lines.findIndex((l) => /^##\s+Questions\b/i.test(l))
    if (start < 0) return []
    const faq = []
    let current = null
    for (const line of lines.slice(start + 1)) {
        if (/^##\s/.test(line)) break
        const q = /^###\s+(.*)$/.exec(line)
        if (q) { current = { q: q[1].trim(), a: [] }; faq.push(current); continue }
        if (current && line.trim()) current.a.push(line.trim())
    }
    const plain = (t) => t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|(^|\s)_|_(?=\s|$)/g, '$1')
    return faq.map((f) => ({ q: f.q, a: plain(f.a.join(' ')) }))
}

// The section headings, for the "On this page" list.
export const tocOf = (body) => String(body).split('\n')
    .map((l) => /^##\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => ({ id: slugify(m[1]), label: m[1].trim() }))

export const readMinutes = (body) => Math.max(1, Math.round(String(body).split(/\s+/).filter(Boolean).length / 220))

// "2026-12-21" -> "21 December 2026"
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const longDate = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : ''
}

// content1b: "₦1,000 to ₦2,500 = Neighbourhood barbershop; ..." -> [{ value, label }], the answer's figures.
export const figuresOf = (text) => String(text || '').split(';')
    .map((part) => part.split('='))
    .filter((p) => p.length === 2 && p[0].trim() && p[1].trim())
    .map(([value, label]) => ({ value: value.trim(), label: label.trim() }))

// A whole post from its file: what the page, the server and llms.txt all need.
export const readPost = (raw) => {
    const { meta, body } = parseFront(raw)
    return {
        slug: meta.slug,
        title: meta.title,
        seoTitle: meta.seo_title || meta.title,
        description: meta.description,
        lede: meta.lede || meta.description,
        published: meta.published,
        checked: meta.checked || meta.published,
        keywords: meta.keywords ? meta.keywords.split(',').map((k) => k.trim()) : [],
        order: Number(meta.order) || 99,
        world: meta.world || 'adire',
        figures: figuresOf(meta.figures),
        image: meta.slug ? `/blog/og/${meta.slug}.png` : null,
        body,
        html: toHtml(body),
        faq: faqOf(body),
        toc: tocOf(body),
        minutes: readMinutes(body),
    }
}
