import { useEffect, useState } from 'react'
import { FileText, ImageIcon, X } from 'lucide-react'
import { fileSize, isImage, listFiles, openFile } from '../../services/chatFiles'

// call2: a guest invited to the call sees the booking's files while the call is on, read-only. The
// chat itself stays between the client and the business.
export const CallFiles = ({ who, onClose }) => {
    const [files, setFiles] = useState(null)
    const [error, setError] = useState('')

    useEffect(() => {
        let alive = true
        const load = () => listFiles(who).then((r) => { if (alive) setFiles(r.files || []) }).catch((err) => { if (alive) setError(err.message) })
        load()
        const timer = setInterval(load, 15000)
        return () => { alive = false; clearInterval(timer) }
    }, [who.token, who.appointmentId]) // eslint-disable-line react-hooks/exhaustive-deps

    const open = async (f) => {
        const tab = window.open('', '_blank')
        if (tab) tab.opener = null
        try {
            const url = await openFile(who, f.id)
            if (tab) tab.location.href = url
        } catch (err) {
            tab?.close()
            setError(err.message)
        }
    }

    return (
        <div className="lc-room__files">
            <header className="lc-chat__inhead">
                <h2 className="lc-chat__inname">Files in this booking</h2>
                <button type="button" className="lc-chat__inclose" aria-label="Close the files" onClick={onClose}><X size={20} aria-hidden="true" /></button>
            </header>
            <div className="lc-room__fileslist">
                {error && <p className="lc-room__filesnote" role="alert">{error}</p>}
                {!error && files === null && <p className="lc-room__filesnote">Loading the files</p>}
                {!error && files?.length === 0 && <p className="lc-room__filesnote">No files yet. Files the client or the business share in the booking chat show here while the call is on.</p>}
                {files?.map((f) => (
                    <div key={f.id} className="lc-chat__file is-theirs">
                        <button type="button" className="lc-chat__filebtn" onClick={() => open(f)} aria-label={`Open ${f.name}, shared by ${f.sender_name}`}>
                            <span className="lc-chat__fileicon" aria-hidden="true">{isImage(f.mime) ? <ImageIcon size={20} /> : <FileText size={20} />}</span>
                            <span className="lc-chat__filetext">
                                <span className="lc-chat__filename">{f.name}</span>
                                <span className="lc-chat__filemeta">{`${f.mime === 'application/pdf' ? 'PDF' : 'Photo'}, ${fileSize(f.size)}`}</span>
                            </span>
                        </button>
                        <span className="lc-chat__fileby">{`Shared by ${f.sender_name || (f.side === 'business' ? 'the business' : 'the client')}`}</span>
                    </div>
                ))}
            </div>
        </div>
    )
}
