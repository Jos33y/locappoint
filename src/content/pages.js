// content2: the pages of their own (help, about), from their Markdown files.
import { readPost } from './markdown'
import help from './pages/help.md?raw'
import about from './pages/about.md?raw'

export const HELP = readPost(help, { base: '' })
export const ABOUT = readPost(about, { base: '' })
