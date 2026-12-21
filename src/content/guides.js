// content2: every guide, read from its Markdown file at build, businesses first, in the order each sets.
import { readPost } from './markdown'

const files = import.meta.glob('./guides/*.md', { query: '?raw', import: 'default', eager: true })

export const GUIDES = Object.values(files).map((raw) => readPost(raw, { base: '/guides' }))
    .sort((a, b) => (a.audience === b.audience ? a.order - b.order : a.audience === 'business' ? -1 : 1))
export const guideBySlug = (slug) => GUIDES.find((g) => g.slug === slug) || null
