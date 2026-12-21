import { HELP } from '../../../content/pages'
import { GUIDES } from '../../../content/guides'
import Article from '../blog/Article'

// content2: short answers, grouped, with the guides after them.
const HelpPage = () => (
    <Article
        doc={HELP}
        more={{ title: 'Step-by-step guides', items: GUIDES.map((g) => ({ title: g.title, to: g.path })) }}
    />
)

export default HelpPage
