// call2: files in the booking chat and the chat inside the call. PDFs and photos are checked before the
// other side sees them; one with contact details is not sent and only the sender is told. In the call,
// either picture can be the big one, both can sit side by side, and the chat opens beside the call on
// a laptop and as a sheet on a phone, counting what came in while it was shut. A guest invited to the
// call sees the booking's files while the call is on.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { settle } from './settle.mjs'

export default async ({ browser, url, check, root }) => {
    const read = (rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8')
    const open = async (route, extra = '', vw = 1280, vh = 800) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await settle(page, 300)
        return page
    }
    const until = (p, fn, ms = 5000, arg) => p.waitForFunction(fn, { timeout: ms }, arg).then(() => true).catch(() => false)
    const text = (p) => p.evaluate(() => document.body.innerText)
    const files = (p) => p.evaluate(() => window.__files)

    // Files, written once: a PDF, a photo, one named as if it held contact details, one not allowed.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'call2-'))
    const pdf = path.join(dir, 'Plan for Saturday.pdf')
    fs.copyFileSync(path.join(root, 'tests', 'fixtures', 'plan.pdf'), pdf)
    const held = path.join(dir, 'Price list contact.pdf')
    fs.copyFileSync(pdf, held)
    const png = path.join(dir, 'Reference.png')
    fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
    const doc = path.join(dir, 'Notes.docx')
    fs.writeFileSync(doc, 'not a pdf')

    // 1. The chat shows files with who shared them; a file opens from a short-lived address.
    let p = await open('/chat/p1', '&chat=1&chatfiles=1', 390, 844)
    let t = await text(p)
    check(/Aftercare guide\.pdf/.test(t) && /PDF, 471 KB/.test(t) && /Shared by You/.test(t), 'a PDF in the chat shows its name, kind, size and who shared it')
    check(/The cut I want\.jpg/.test(t) && /Shared by Ana Silva/.test(t), 'a photo from the other side says who shared it')
    check(await p.evaluate(() => !!document.querySelector('.lc-chat__attach[aria-label="Send a PDF or photo"]')), 'the composer has a way to send a PDF or photo')
    const attach = await p.evaluate(() => { const b = document.querySelector('.lc-chat__attach').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)] })
    check(attach[0] >= 44 && attach[1] >= 44, `the paperclip is a 44 px target on a phone: ${attach}`)

    // 2. Sending: a PDF arrives as a card; one with contact details is held with the reason; the
    //    sender is told only that; a sixth file is not sent with the first five.
    const input = await p.$('.lc-chat__compose input[type="file"]')
    await input.uploadFile(pdf)
    check(await until(p, () => [...document.querySelectorAll('.lc-chat__file:not(.is-pending) .lc-chat__filename')].some((n) => n.textContent === 'Plan for Saturday.pdf')), 'a PDF sent from the chat arrives as a file card')
    let asked = await files(p)
    check(asked.some((f) => f.action === 'start' && f.mime === 'application/pdf' && f.name === 'Plan for Saturday.pdf' && f.appointment_id === 'p1') && asked.some((f) => f.action === 'check'), 'the file is placed, uploaded, then checked before it is shown')
    await input.uploadFile(held)
    check(await until(p, () => /This file has contact details, so LocAppoint did not send it\./.test(document.querySelector('.lc-chat__file.is-held')?.textContent || '')), 'a file with contact details is not sent, and the sender reads why')
    await p.evaluate(() => document.querySelector('.lc-chat__file.is-held .lc-chat__filex')?.click())
    check(await until(p, () => !document.querySelector('.lc-chat__file.is-held')), 'the note can be dismissed')
    await input.uploadFile(doc)
    check(await until(p, () => /is not a PDF or a photo/.test(document.querySelector('.lc-chat__file.is-held')?.textContent || '')), 'another kind of file is refused on the spot, by name')
    check(!(await files(p)).some((f) => f.name === 'Notes.docx'), 'a refused file is never uploaded')
    await p.evaluate(() => document.querySelector('.lc-chat__file.is-held .lc-chat__filex')?.click())
    const six = []
    for (let i = 1; i <= 6; i += 1) { const f = path.join(dir, `Page ${i}.pdf`); fs.copyFileSync(pdf, f); six.push(f) }
    const before = (await files(p)).filter((f) => f.action === 'start').length
    await input.uploadFile(...six)
    await until(p, () => document.querySelectorAll('.lc-chat__file.is-pending').length === 0, 6000)
    const started = (await files(p)).filter((f) => f.action === 'start').length - before
    t = await text(p)
    check(started === 5 && /You can send 5 files at a time, so the first 5 are on their way\./.test(t), `five files at a time, said plainly: ${started}`)
    check(p.errors.length === 0, `no page errors while sending: ${p.errors.join(' | ')}`)
    await p.close()

    // A photo is made a JPEG before it leaves.
    p = await open('/chat/p1', '&chat=1', 390, 844)
    await (await p.$('.lc-chat__compose input[type="file"]')).uploadFile(png)
    await until(p, () => document.querySelectorAll('.lc-chat__file.is-pending').length === 0 && document.querySelectorAll('.lc-chat__file').length > 0, 6000)
    asked = await files(p)
    check(asked.some((f) => f.action === 'start' && f.mime === 'image/jpeg' && f.name === 'Reference.jpg'), 'a photo is sent as a JPEG, renamed to match')
    await p.close()

    // A file deleted after its time says so instead of opening.
    p = await open('/chat/p1', '&chat=1&chatfiles=1&filesgone=1', 390, 844)
    await until(p, () => /This file has been deleted/.test(document.body.innerText), 4000)
    t = await text(p)
    check(/This file has been deleted\. Files are kept for 90 days after the booking\./.test(t), 'a deleted photo says it was deleted and how long files are kept')
    await p.close()

    // A closed chat keeps its files to open, and says files are kept too.
    p = await open('/chat/p1', '&chat=1&chatfiles=1&chatclosed=1', 390, 844)
    t = await text(p)
    check(/Aftercare guide\.pdf/.test(t) && !(await p.$('.lc-chat__attach')) && /Messages and files are kept for 90 days, then deleted\./.test(t), 'after the chat closes the files stay, read-only, and nothing can be added')
    await p.close()

    // 3. In the call: swap, side by side, the chat beside the call on a laptop.
    p = await open('/call/on2', '&room=two&onlinebooking=1&chatfiles=1&callrole=member')
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Join now')?.click())
    await until(p, () => !!document.querySelector('.lc-room__controls'), 8000)
    check(await p.evaluate(() => !!document.querySelector('button.lc-room__me[aria-label="Show yourself big"]')), 'your small picture is a button that makes you big')
    await p.click('button.lc-room__me')
    await until(p, () => !!document.querySelector('button.lc-room__me[aria-label^="Show "]:not([aria-label="Show yourself big"])'))
    check(await p.evaluate(() => /You/.test(document.querySelector('.lc-room__tile.is-main .lc-room__label')?.textContent || '')), 'after the tap, you are the big picture and they are in the corner')
    await p.click('button.lc-room__me')
    await p.click('.lc-room__more .lc-room__ctl')
    await p.evaluate(() => [...document.querySelectorAll('.lc-room__menu-item')].find((b) => b.textContent === 'Side by side')?.click())
    await until(p, () => document.querySelectorAll('.lc-room__duo .lc-room__tile.is-main').length === 2)
    const duo = await p.evaluate(() => [...document.querySelectorAll('.lc-room__duo .lc-room__tile')].map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)] }))
    check(duo.length === 2 && duo[0][1] === duo[1][1] && Math.abs(duo[0][2] - duo[1][2]) <= 2 && duo[1][0] > duo[0][0], `side by side on a laptop: two equal pictures in a row ${JSON.stringify(duo)}`)
    await p.click('.lc-room__more .lc-room__ctl')
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-room__menu-item')].some((b) => b.textContent === 'One big, one small')), 'the menu offers the way back to one big, one small')
    await p.keyboard.press('Escape')

    // Messages while the chat is shut are counted on its button.
    await until(p, () => !!document.querySelector('.lc-room__panel[hidden]'), 4000)
    await p.evaluate(() => window.__rt?.('booking_messages', 'INSERT', { id: 'live1', appointment_id: 'on2', side: 'client', sender_name: 'Ana Silva', kind: 'text', body: 'Can you see the photo?', created_at: new Date().toISOString() }))
    const badge = await until(p, () => document.querySelector('.lc-room__badge')?.textContent === '1', 4000)
    check(badge, 'a message that comes in while the chat is shut shows 1 on the Chat button')
    await p.click('.lc-room__ctlwrap .lc-room__ctl')
    await until(p, () => !document.querySelector('.lc-room__panel[hidden]') && /Chat with Ana/.test(document.querySelector('.lc-room__panel')?.innerText || ''))
    const side = await p.evaluate(() => {
        const panel = document.querySelector('.lc-room__panel').getBoundingClientRect()
        const stage = document.querySelector('.lc-room__stage').getBoundingClientRect()
        return { panelLeft: Math.round(panel.left), panelW: Math.round(panel.width), stageRight: Math.round(stage.right), vw: innerWidth, badge: !!document.querySelector('.lc-room__badge') }
    })
    check(side.panelW === 360 && side.panelLeft === side.vw - 360 && side.stageRight <= side.panelLeft && !side.badge, `on a laptop the chat sits beside the call, which gives it room: ${JSON.stringify(side)}`)
    t = await p.evaluate(() => document.querySelector('.lc-room__panel').innerText)
    check(/Aftercare guide\.pdf/.test(t) && /The cut I want\.jpg/.test(t) && /Can you see the photo\?/.test(t), 'the chat in the call has the booking\'s messages and files')
    await p.click('.lc-chat__inclose')
    check(await until(p, () => !!document.querySelector('.lc-room__panel[hidden]')), 'Close shuts the chat and the call has the whole screen again')
    check(p.errors.length === 0, `no page errors in the call: ${p.errors.join(' | ')}`)
    await p.close()

    // On a phone: six controls fit on one row; the chat is a sheet over the call.
    p = await open('/call/on2', '&room=two&onlinebooking=1&chatfiles=1', 390, 844)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Join now')?.click())
    await until(p, () => !!document.querySelector('.lc-room__controls'), 8000)
    const row = await p.evaluate(() => {
        const ctls = [...document.querySelectorAll('.lc-room__controls .lc-room__ctl')].filter((b) => b.offsetParent)
        const tops = new Set(ctls.map((b) => Math.round(b.getBoundingClientRect().top)))
        const right = Math.max(...ctls.map((b) => b.getBoundingClientRect().right))
        return { n: ctls.length, rows: tops.size, right: Math.round(right), size: Math.round(ctls[0].getBoundingClientRect().height) }
    })
    check(row.rows === 1 && row.right <= 390 && row.size >= 44, `the controls fit one row on a phone, each at least 44 px: ${JSON.stringify(row)}`)
    await p.click('.lc-room__ctlwrap .lc-room__ctl')
    await until(p, () => /Chat with Lawrence/.test(document.querySelector('.lc-room__panel')?.innerText || ''))
    const sheet = await p.evaluate(() => { const r = document.querySelector('.lc-room__panel').getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width), bottom: Math.round(r.bottom), top: Math.round(r.top), vh: innerHeight } })
    check(sheet.left === 0 && sheet.width === 390 && sheet.bottom === sheet.vh && sheet.top > 80, `on a phone the chat is a sheet over the call, the call still showing above it: ${JSON.stringify(sheet)}`)
    await p.close()

    // A phone held upright puts side by side one above the other.
    p = await open('/call/on2', '&room=two', 390, 844)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Join now')?.click())
    await until(p, () => !!document.querySelector('.lc-room__controls'), 8000)
    await p.click('.lc-room__more .lc-room__ctl')
    await p.evaluate(() => [...document.querySelectorAll('.lc-room__menu-item')].find((b) => b.textContent === 'Side by side')?.click())
    await until(p, () => document.querySelectorAll('.lc-room__duo .lc-room__tile').length === 2)
    const stack = await p.evaluate(() => [...document.querySelectorAll('.lc-room__duo .lc-room__tile')].map((x) => Math.round(x.getBoundingClientRect().top)))
    check(stack.length === 2 && stack[1] > stack[0], `on an upright phone the two pictures stack: ${stack}`)
    await p.close()

    // 4. A guest invited to the call sees the files, not the chat.
    p = await open(`/join/${'c'.repeat(64)}`, '&room=two&chatfiles=1', 390, 844)
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Join now')?.click())
    await until(p, () => !!document.querySelector('.lc-room__controls'), 8000)
    check(await p.evaluate(() => !document.querySelector('.lc-room__ctlwrap') && !!document.querySelector('.lc-room__ctl[aria-label="Files in this booking"]')), 'a guest has Files, not the chat')
    await p.click('.lc-room__ctl[aria-label="Files in this booking"]')
    await until(p, () => /Aftercare guide\.pdf/.test(document.querySelector('.lc-room__panel')?.innerText || ''))
    t = await p.evaluate(() => document.querySelector('.lc-room__panel')?.innerText || '')
    check(/Files in this booking/.test(t) && /Aftercare guide\.pdf/.test(t) && /Shared by Lawrence Philip/.test(t) && !/Message /.test(t), 'the guest sees the files and who shared them, and cannot write')
    await p.close()

    // 5. The rules the database and the check keep.
    const sql = read('supabase/migrations/call2.sql')
    check(/10485760/.test(sql) && /chat_files_max\(\) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS \$\$ SELECT 20 \$\$/.test(sql), 'the database holds 10 MB a file and 20 a booking')
    check(/'application\/pdf', 'image\/jpeg', 'image\/png', 'image\/webp'/.test(sql) && /public, false|public = false/.test(sql), 'PDFs and photos only, in a private bucket')
    check(/interval '90 days'/.test(sql) && /support_tickets t WHERE t\.appointment_id = a\.id AND t\.status <> 'closed'/.test(sql), 'files go 90 days after the booking, unless a Support ticket about it is open')
    check(/chat_has_contact\(concat_ws\(' ', f\.name, p_text\)\)/.test(sql) && /'Shared a file: ' \|\| f\.name/.test(sql), 'every file\'s text goes through the chat\'s contact rules before it is sent')
    const fn = read('supabase/functions/chatfile/index.ts')
    check(/This file has contact details, so LocAppoint did not send it\./.test(fn) && /type: 'document'/.test(fn) && /createSignedUrl\(f\.path, 300/.test(fn), 'the check reads PDFs and photos; files open from addresses that last 5 minutes')
    check(/if \(KEY\)/.test(fn) && /Automatic check is off/.test(fn), 'without the key nothing is sent unchecked')
}
