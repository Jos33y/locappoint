// content1: every post, read from its Markdown file at build, in the order each file sets.
import { readPost } from './markdown'

const files = import.meta.glob('./blog/*.md', { query: '?raw', import: 'default', eager: true })

export const POSTS = Object.values(files).map(readPost).sort((a, b) => a.order - b.order)
export const postBySlug = (slug) => POSTS.find((p) => p.slug === slug) || null
