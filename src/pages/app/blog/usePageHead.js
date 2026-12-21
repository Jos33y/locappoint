import { useEffect } from 'react'

// content1: the tab title and description while the page is open in the app. The server already sends
// them with the page; this keeps them right after moving between posts without a reload.
const usePageHead = (title, description) => {
    useEffect(() => {
        if (title) document.title = title
        const tag = document.querySelector('meta[name="description"]')
        if (tag && description) tag.setAttribute('content', description)
    }, [title, description])
}

export default usePageHead
