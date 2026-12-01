import { useEffect, useState } from 'react'
import { FileText, ImageIcon, Loader2, ShieldCheck, X } from 'lucide-react'
import { fileSize, isImage, openFile } from '../../services/chatFiles'

// call2: a file in the booking chat. A photo shows small; a PDF shows its name. Tapping opens it in a
// new tab from a short-lived address. Every file says who shared it.
const kindOf = (mime) => (mime === 'application/pdf' ? 'PDF' : 'Photo')

export const FileCard = ({ m, mine, who, otherName }) => {
    const p = m.payload || {}
    const photo = isImage(p.mime)
    const [thumb, setThumb] = useState(null)
    const [gone, setGone] = useState('')
    const [opening, setOpening] = useState(false)

    useEffect(() => {
        if (!photo || !p.file_id) return undefined
        let alive = true
        openFile(who, p.file_id).then((url) => { if (alive) setThumb(url) }).catch((err) => { if (alive && err.status === 410) setGone(err.message) })
        return () => { alive = false }
    }, [photo, p.file_id]) // eslint-disable-line react-hooks/exhaustive-deps

    const open = async () => {
        if (opening || gone) return
        // A new tab opened at once, so the browser does not treat it as a pop-up; it gets its address after.
        const tab = window.open('', '_blank')
        if (tab) tab.opener = null
        setOpening(true)
        try {
            const url = await openFile(who, p.file_id)
            if (tab) tab.location.href = url
            else window.location.assign(url)
        } catch (err) {
            tab?.close()
            setGone(err.message || 'We could not open the file. Try again.')
        } finally {
            setOpening(false)
        }
    }

    const by = mine ? 'You' : m.sender_name || otherName
    return (
        <div className={`lc-chat__file${mine ? ' is-mine' : ' is-theirs'}`}>
            <button type="button" className="lc-chat__filebtn" onClick={open} disabled={Boolean(gone)} aria-label={`Open ${p.name}, ${kindOf(p.mime)}, ${fileSize(p.size)}, shared by ${by}`}>
                {photo && thumb && !gone
                    ? <img className="lc-chat__filethumb" src={thumb} alt="" loading="lazy" />
                    : <span className="lc-chat__fileicon" aria-hidden="true">{photo ? <ImageIcon size={20} /> : <FileText size={20} />}</span>}
                <span className="lc-chat__filetext">
                    <span className="lc-chat__filename">{p.name}</span>
                    <span className="lc-chat__filemeta">{gone || `${kindOf(p.mime)}, ${fileSize(p.size)}`}</span>
                </span>
                {opening && <Loader2 size={16} className="lc-chat__filespin" aria-hidden="true" />}
            </button>
            <span className="lc-chat__fileby">{`Shared by ${by}`}</span>
        </div>
    )
}

// A file of yours on its way: uploading and checking, or not sent with the reason. Only you see it.
export const FilePending = ({ item, onDismiss }) => (
    <div className={`lc-chat__file is-mine is-pending${item.state === 'held' || item.state === 'failed' ? ' is-held' : ''}`} role="status">
        <div className="lc-chat__filebtn" aria-hidden={item.state === 'sending' || undefined}>
            <span className="lc-chat__fileicon" aria-hidden="true">
                {item.state === 'sending' ? <Loader2 size={20} className="lc-chat__filespin" /> : <ShieldCheck size={20} />}
            </span>
            <span className="lc-chat__filetext">
                <span className="lc-chat__filename">{item.name}</span>
                <span className="lc-chat__filemeta">{item.state === 'sending' ? 'Checking before it is sent' : item.said}</span>
            </span>
            {item.state !== 'sending' && (
                <button type="button" className="lc-chat__filex" aria-label={`Dismiss ${item.name}`} onClick={() => onDismiss(item.key)}><X size={16} aria-hidden="true" /></button>
            )}
        </div>
        {item.state === 'sending' && <span className="sr-only">{`Sending ${item.name}`}</span>}
    </div>
)
