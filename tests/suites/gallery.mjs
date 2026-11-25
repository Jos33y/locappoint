// gallery1: the work gallery. The owner's screen with every photo state, adding a photo (made smaller,
// uploaded to the inbox, registered, checked), the photo sheet, the public Gallery section and its
// full-screen view, reports, and the admin review queue.

export default async ({ browser, url, check, cover }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const open = async (path, extra = '', vw = 1272, vh = 800) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(path)}${extra}`, { waitUntil: 'networkidle0' })
        await wait(1000)
        return page
    }

    // The owner's gallery: tiles in order, state labels only where a photo is not live, the count.
    let p = await open('/portal/gallery', '&gallery=1')
    const owner = await p.evaluate(() => ({
        title: document.querySelector('.biz-page__title')?.textContent || '',
        tiles: [...document.querySelectorAll('.lc-gal-tile:not(.lc-gal-tile--add)')].map((t) => t.getAttribute('aria-label')),
        tags: [...document.querySelectorAll('.lc-gal-tag')].map((t) => t.textContent.trim()),
        bar: document.querySelector('.lc-gal-bar')?.textContent || '',
        add: document.querySelector('.lc-gal-tile--add')?.textContent || '',
        info: Boolean(document.querySelector('.lc-gal-info')),
    }))
    check(owner.title === 'Work gallery', `the page is Work gallery: ${owner.title}`)
    check(owner.tiles.length === 6 && /^Haircut, on your page$/.test(owner.tiles[0]) && /In review/.test(owner.tiles[3]) && /Not shown/.test(owner.tiles[4]) && /Checking/.test(owner.tiles[5]), `tiles in order with their states: ${owner.tiles.join(' | ')}`)
    check(owner.tags.join(',') === 'In review,Not shown,Checking', `labels only on photos that are not live: ${owner.tags.join(',')}`)
    check(/6 of 12/.test(owner.bar) && /6 places left/.test(owner.add), `the count and places left: ${owner.bar} / ${owner.add}`)
    check(!owner.info, 'a business whose photos were approved before sees no first-photos note')

    // The photo sheet for a photo stopped for a number: the reason, ask us to look, replace, delete.
    await p.evaluate(() => [...document.querySelectorAll('.lc-gal-tile')][4].click())
    await wait(500)
    const stop = await p.evaluate(() => ({
        text: document.querySelector('.lc-gal-stop')?.textContent || '',
        buttons: [...document.querySelectorAll('[role="dialog"] button')].map((b) => b.textContent.trim()).filter(Boolean),
    }))
    check(/phone number, an email or a social handle/.test(stop.text) && /Ask us to look/.test(stop.text), `a stopped photo says why and offers a second look: ${stop.text}`)
    check(stop.buttons.includes('Replace photo') && stop.buttons.includes('Delete') && stop.buttons.includes('Move earlier'), `replace, delete and move: ${stop.buttons.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-gal-link')].find((b) => /Ask us to look/.test(b.textContent))?.click())
    await wait(700)
    check(await p.evaluate(() => [...document.querySelectorAll('.lc-gal-tag')].map((t) => t.textContent.trim()).join(',')) === 'In review,In review,Checking', 'asking for a look sends it to review')
    // Delete asks twice.
    await p.evaluate(() => document.querySelector('[role="dialog"] .lc-gal-danger')?.click())
    await wait(300)
    check(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => /Delete for good/.test(b.textContent))), 'delete asks once more before it deletes')
    check(p.errors.length === 0, `no page errors on the gallery: ${p.errors.join(' | ')}`)
    await p.close()

    // ownerfix1: drag to reorder. A mouse drags the first photo onto the fourth place; the order saves.
    p = await open('/portal/gallery', '&gallery=1')
    const order = () => p.evaluate(() => [...document.querySelectorAll('[data-photo]')].map((t) => t.dataset.photo))
    const before = await order()
    const centre = (i) => p.evaluate((i) => { const r = document.querySelectorAll('[data-photo]')[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, i)
    const hint = await p.evaluate(() => document.querySelector('.lc-gal-bar__hint')?.textContent || '')
    check(hint === 'Drag a photo to a new place', `the bar says photos drag: ${hint}`)
    let [x, y] = await centre(0)
    const [tx, ty] = await centre(3)
    await p.mouse.move(x, y); await p.mouse.down()
    await p.mouse.move(x + 20, y, { steps: 3 })
    const mid = await p.evaluate(() => ({ ghost: Boolean(document.querySelector('.lc-gal-ghost img')), slot: document.querySelectorAll('.lc-gal-cell.is-slot').length }))
    await p.mouse.move(tx, ty, { steps: 8 }); await wait(100)
    await p.mouse.up(); await wait(700)
    const after = await order()
    const saved = await p.evaluate(() => (window.__calls || []).filter((c) => c[0] === 'rpc' && c[1] === 'gallery_order').map((c) => c[2].p_ids))
    check(mid.ghost && mid.slot === 1, 'while dragging the photo follows the pointer and its place shows as a slot')
    check(after[3] === before[0] && after.slice(0, 3).join() === before.slice(1, 4).join(), `the first photo now sits fourth: ${after.join(',')}`)
    check(saved.length === 1 && saved[0].join() === after.join(), `the new order is saved once: ${JSON.stringify(saved)}`)
    check(!(await p.evaluate(() => Boolean(document.querySelector('[role="dialog"]')))), 'the drag does not open the photo')
    // A plain click still opens it.
    ;[x, y] = await centre(1)
    await p.mouse.click(x, y); await wait(500)
    check(await p.evaluate(() => Boolean(document.querySelector('[role="dialog"]'))), 'a click without moving opens the photo')
    check(p.errors.length === 0, `no page errors dragging: ${p.errors.join(' | ')}`)
    await p.close()

    // The keyboard: the handle picks a photo up, the arrows move it, Enter drops it, Escape puts it back.
    p = await open('/portal/gallery', '&gallery=1')
    const kb0 = await order()
    await p.focus(`[data-grip="${kb0[1]}"]`)
    const tip = await p.evaluate(() => getComputedStyle(document.activeElement, '::after').content)
    await p.keyboard.press('Enter'); await wait(100)
    const said = await p.evaluate(() => document.querySelector('.lc-gal-say')?.textContent || '')
    await p.keyboard.press('ArrowRight'); await wait(100)
    await p.keyboard.press('ArrowRight'); await wait(100)
    const focusKept = await p.evaluate((id) => document.activeElement?.dataset?.grip === id, kb0[1])
    await p.keyboard.press('Enter'); await wait(700)
    const kb1 = await order()
    check(/Drag to move/.test(tip), `the handle names itself: ${tip}`)
    check(/Picked up/.test(said) && /arrow keys/.test(said), `the screen reader is told how to move it: ${said}`)
    check(focusKept && kb1[3] === kb0[1], `arrows move it two places and the handle keeps focus: ${kb1.join(',')}`)
    await p.focus(`[data-grip="${kb1[0]}"]`)
    await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Escape'); await wait(300)
    check((await order()).join() === kb1.join(), 'Escape puts it back')
    await p.close()

    // A finger: a swipe scrolls, a hold then drag moves the photo.
    p = await open('/portal/gallery', '&gallery=1', 390, 844)
    const t0 = await order()
    check(await p.evaluate(() => document.querySelector('.lc-gal-bar__hint')?.textContent === 'Hold a photo, then drag it to a new place'), 'on a phone the bar says to hold first')
    ;[x, y] = await centre(0)
    const [hx, hy] = await centre(2)
    await p.touchscreen.touchStart(x, y); await wait(500)
    await p.touchscreen.touchMove(x + 10, y); await wait(50)
    await p.touchscreen.touchMove(hx, hy); await wait(100)
    await p.touchscreen.touchEnd(); await wait(700)
    const t1 = await order()
    check(t1[2] === t0[0], `holding then dragging moves it: ${t1.join(',')}`)
    ;[x, y] = await centre(0)
    await p.touchscreen.touchStart(x, y); await wait(40)
    await p.touchscreen.touchMove(x, y - 120); await wait(40)
    await p.touchscreen.touchEnd(); await wait(500)
    check((await order()).join() === t1.join(), 'a quick swipe does not move anything')
    check(p.errors.length === 0, `no page errors on a phone: ${p.errors.join(' | ')}`)
    await p.close()

    // ownerfix2: on a large screen the full-screen view sits above the site header, and Close and the
    // arrows are where a click lands, beside the photo, not on it.
    p = await open('/femtos-barbearia', '&gallery=1', 1920, 878)
    await p.evaluate(() => document.querySelector('.lc-pubgal__tile')?.click())
    await wait(500)
    const wide = await p.evaluate(() => {
        const hit = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(sel) === el }
        const img = document.querySelector('.lc-view__stage img').getBoundingClientRect()
        const prev = document.querySelector('.lc-view__nav.is-prev').getBoundingClientRect()
        const next = document.querySelector('.lc-view__nav.is-next').getBoundingClientRect()
        return { close: hit('.lc-view__icon'), prev: hit('.lc-view__nav.is-prev'), next: hit('.lc-view__nav.is-next'), onBody: document.querySelector('.lc-view')?.parentElement === document.body, clear: prev.right <= img.left && next.left >= img.right, size: Math.round(next.width) }
    })
    check(wide.onBody && wide.close && wide.prev && wide.next, `Close and both arrows can be clicked on a large screen: ${JSON.stringify(wide)}`)
    check(wide.clear && wide.size === 56, 'the arrows sit beside the photo, large')
    await p.close()

    // A new business: the first-photos note; with no photos, the page says no section shows.
    p = await open('/portal/gallery', '&galleryfirst=1')
    const first = await p.evaluate(() => ({ info: document.querySelector('.lc-gal-info')?.textContent || '', note: document.body.textContent }))
    check(/seen by our team before they go on your page/.test(first.info), `a new business is told its first photos wait for us: ${first.info}`)
    check(/your page shows no gallery at all/.test(first.note), 'with no photos the owner learns the page shows no gallery')

    // Adding a photo: made smaller, uploaded to the inbox, registered with its service, then checked.
    const input = await p.$('.lc-gal-file')
    await input.uploadFile(cover)
    await p.waitForSelector('.lc-gal-strip__item img', { timeout: 8000 }).catch(() => {})
    await wait(300)
    const sheet = await p.evaluate(() => ({ title: document.querySelector('[role="dialog"] h2')?.textContent || '', chips: [...document.querySelectorAll('.lc-gal-chip')].map((c) => c.textContent.trim()) }))
    check(/Add 1 photo/.test(sheet.title) && sheet.chips.includes('Haircut') && sheet.chips.includes('No service'), `the add sheet asks which service: ${sheet.title} / ${sheet.chips.join(', ')}`)
    await p.evaluate(() => [...document.querySelectorAll('.lc-gal-chip')].find((c) => c.textContent.trim() === 'Haircut')?.click())
    await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find((b) => /^Add 1 photo$/.test(b.textContent.trim()))?.click())
    await wait(1500)
    const added = await p.evaluate(() => {
        const log = window.__calls || []
        return {
            upload: log.find((c) => c[0] === 'upload')?.[1] || '',
            add: log.find((c) => c[0] === 'rpc' && c[1] === 'gallery_add')?.[2] || null,
            check: log.some((c) => c[0] === 'fn' && c[1] === 'gallery' && c[2]?.action === 'check'),
            tiles: document.querySelectorAll('.lc-gal-tile:not(.lc-gal-tile--add)').length,
        }
    })
    check(/^b1\/[0-9a-f-]{36}\.jpg$/.test(added.upload), `the photo goes to the inbox under the business: ${added.upload}`)
    check(added.add && added.add.p_service === 's1' && added.add.p_width <= 1600 && added.add.p_height <= 1600, `registered with its service, made smaller: ${JSON.stringify(added.add)}`)
    check(added.check && added.tiles === 1, `then checked, and in the grid: ${added.check} ${added.tiles}`)
    check(p.errors.length === 0, `no page errors adding a photo: ${p.errors.join(' | ')}`)
    await p.close()

    // Phones: nothing runs off the screen, tiles are three across.
    for (const [w, h] of [[320, 640], [390, 844]]) {
        p = await open('/portal/gallery', '&gallery=1', w, h)
        const r = await p.evaluate(() => {
            const tiles = [...document.querySelectorAll('.lc-gal-tile')]
            const tops = tiles.slice(0, 3).map((t) => Math.round(t.getBoundingClientRect().top))
            return { overflow: document.documentElement.scrollWidth > window.innerWidth, row: tops.every((t) => t === tops[0]), size: Math.round(tiles[0]?.getBoundingClientRect().width || 0) }
        })
        check(!r.overflow && r.row && r.size >= 80, `the gallery fits at ${w}px, three across (${r.size}px)`)
        await p.close()
    }

    // The public page: the Gallery under the services, live photos only, filters for two services.
    p = await open('/femtos-barbearia', '&gallery=1', 390, 844)
    const pub = await p.evaluate(() => {
        const sec = document.querySelector('.lc-pubgal')
        const menu = document.querySelector('.lc-pub__menu')
        return {
            title: sec?.querySelector('h2')?.textContent || '',
            count: sec?.querySelector('.lc-pub__sechead p')?.textContent || '',
            tiles: sec ? sec.querySelectorAll('.lc-pubgal__tile').length : 0,
            filters: [...(sec?.querySelectorAll('.lc-pubgal__chip') || [])].map((c) => c.textContent.trim()),
            after: Boolean(menu && sec && sec.getBoundingClientRect().top >= menu.getBoundingClientRect().bottom),
        }
    })
    check(pub.title === 'Gallery' && pub.count === '3 photos' && pub.tiles === 3, `three live photos, no others: ${pub.title} ${pub.count} ${pub.tiles}`)
    check(pub.after, 'The gallery shows under the services on screen, not only in the markup')
    check(pub.filters.join('|') === 'All|Haircut1|Beard trim1', `filters when two services have photos: ${pub.filters.join('|')}`)

    // The full-screen view: counter, the service with Book this, next by arrow key, report, Escape.
    await p.evaluate(() => document.querySelector('.lc-pubgal__tile')?.click())
    await wait(400)
    const view = await p.evaluate(() => ({
        count: document.querySelector('.lc-view__count')?.textContent || '',
        name: document.querySelector('.lc-view__name')?.textContent || '',
        book: Boolean([...document.querySelectorAll('.lc-view button')].find((b) => b.textContent === 'Book this')),
        focus: document.activeElement?.getAttribute('aria-label') || '',
    }))
    check(view.count === '1 of 3' && view.name === 'Haircut' && view.book, `the view shows the service and Book this: ${JSON.stringify(view)}`)
    check(view.focus === 'Close', 'focus moves to Close when the view opens')
    await p.keyboard.press('ArrowRight')
    await wait(200)
    check(await p.evaluate(() => document.querySelector('.lc-view__count')?.textContent) === '2 of 3', 'the arrow key moves to the next photo')
    await p.evaluate(() => [...document.querySelectorAll('.lc-view button')].find((b) => /Report/.test(b.textContent))?.click())
    await wait(200)
    await p.evaluate(() => [...document.querySelectorAll('.lc-view__reason')].find((b) => /phone number/.test(b.textContent))?.click())
    await wait(400)
    const rep = await p.evaluate(() => ({ sent: window.__reports || [], done: document.querySelector('.lc-view__done')?.textContent || '' }))
    check(rep.sent.length === 1 && rep.sent[0].p_reason === 'contact' && rep.sent[0].p_photo === 'g2' && rep.done === 'Reported', `a report goes with its reason: ${JSON.stringify(rep)}`)
    await p.keyboard.press('Escape')
    await wait(200)
    check(!(await p.evaluate(() => Boolean(document.querySelector('.lc-view')))), 'Escape closes the view')
    // Book this opens the booking sheet for that service.
    await p.evaluate(() => document.querySelector('.lc-pubgal__tile')?.click())
    await wait(300)
    await p.evaluate(() => [...document.querySelectorAll('.lc-view button')].find((b) => b.textContent === 'Book this')?.click())
    await wait(800)
    check(await p.evaluate(() => !document.querySelector('.lc-view') && Boolean(document.querySelector('[role="dialog"]'))), 'Book this closes the view and opens the booking')
    check(!(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'the public page fits at 390px with the gallery')
    check(p.errors.length === 0, `no page errors on the public gallery: ${p.errors.join(' | ')}`)
    await p.close()

    // More than six: five shown and "+N more" on the sixth, which shows the rest.
    p = await open('/femtos-barbearia', '&gallerybig=1', 320, 640)
    const big = await p.evaluate(() => ({ tiles: document.querySelectorAll('.lc-pubgal__tile').length, more: document.querySelector('.lc-pubgal__more')?.textContent || '', overflow: document.documentElement.scrollWidth > window.innerWidth }))
    check(big.tiles === 6 && big.more === '+2 more' && !big.overflow, `six tiles with +2 more at 320: ${JSON.stringify(big)}`)
    await p.evaluate(() => document.querySelector('.lc-pubgal__more')?.click())
    await wait(300)
    check(await p.evaluate(() => document.querySelectorAll('.lc-pubgal__tile').length) === 7, 'the rest show on tap')
    await p.close()

    // No live photo: no section at all.
    p = await open('/femtos-barbearia', '', 390, 844)
    check(!(await p.evaluate(() => Boolean(document.querySelector('.lc-pubgal')))), 'no gallery section without photos')
    await p.close()

    // adminfix1: the queue gives each photo one verdict, marks contact details in the text, decides by
    // icon, and opens any photo full screen to step through the whole queue.
    p = await open('/admin-shell/gallery', '&gallery=1&gallerycontact=1&guest=1', 1440, 900)
    await wait(600)
    const adm = await p.evaluate(() => ({
        head: document.querySelector('.gr-head h2')?.textContent || '',
        group: document.querySelector('.gr-group__head h3')?.textContent || '',
        verdicts: [...document.querySelectorAll('.gr-card .gr-verdict')].map((v) => v.textContent),
        mark: [...document.querySelectorAll('.gr-card mark')].map((m) => m.textContent),
        views: [...document.querySelectorAll('.gr-views button')].map((b) => b.textContent),
        labels: [...document.querySelectorAll('.gr-card .al-ib')].map((b) => b.getAttribute('aria-label')),
        wordy: [...document.querySelectorAll('.gr-card .al-ib')].some((b) => b.textContent.trim()),
    }))
    check(/Gallery review/.test(adm.head) && adm.group === 'Femtos Barbearia', `the queue has its heading and a group per business: ${adm.head} / ${adm.group}`)
    check(adm.verdicts.join('|') === 'Fit to show|Contact details|Fit to show', `one verdict per photo, contact details never called safe: ${adm.verdicts.join('|')}`)
    check(adm.mark.some((m) => /384 33 737/.test(m)), `the number in the text is marked: ${adm.mark.join(', ')}`)
    check(adm.views[0] === 'First photos3' && adm.views.length === 4, `four queues: ${adm.views.join(', ')}`)
    check(adm.labels.includes('Approve') && adm.labels.includes('Remove') && !adm.wordy, `approve and remove are icons with names: ${adm.labels.join(', ')}`)
    check(await p.evaluate(() => document.querySelector('.gr-group__tools .al-ib')?.getAttribute('aria-label')) === 'Approve the 2 fit to show', 'approve all takes only the photos fit to show')
    // Remove offers the reasons, with contact details first in line for a contact photo.
    await p.evaluate(() => [...document.querySelectorAll('.gr-card')][1].querySelector('[aria-label="Remove"]').click())
    await wait(200)
    check(await p.evaluate(() => document.querySelector('.gr-menu .is-suggested')?.textContent) === 'Contact details', 'remove suggests the reason the check found')
    await p.keyboard.press('Escape')
    await wait(150)
    // Full screen: open, arrows, Escape.
    await p.evaluate(() => document.querySelector('.gr-card__img').click())
    await wait(300)
    const v1 = await p.evaluate(() => ({ open: Boolean(document.querySelector('.gr-view[role="dialog"]')), count: document.querySelector('.gr-count')?.textContent, verdict: document.querySelector('.gr-view .gr-verdict')?.textContent, focus: document.activeElement?.classList.contains('gr-view') }))
    check(v1.open && v1.count === '1 of 3' && v1.verdict === 'Fit to show' && v1.focus, `a photo opens full screen with its verdict: ${JSON.stringify(v1)}`)
    await p.keyboard.press('ArrowRight')
    await wait(200)
    check(await p.evaluate(() => document.querySelector('.gr-count')?.textContent) === '2 of 3' && /Contact details/.test(await p.evaluate(() => document.querySelector('.gr-view .gr-verdict')?.textContent)), 'the arrow key moves to the next photo')
    await p.keyboard.press('z')
    await wait(150)
    check(await p.evaluate(() => document.querySelector('.gr-view__stage').classList.contains('is-zoom')), 'Z shows the real size')
    await p.keyboard.press('ArrowLeft')
    await wait(150)
    await p.evaluate(() => document.querySelector('.gr-view [aria-label="Approve"]').click())
    await wait(800)
    check(await p.evaluate(() => (window.__calls || []).some((c) => c[0] === 'fn' && c[1] === 'gallery' && c[2]?.action === 'approve' && c[2]?.photo_id === 'g4')), 'Approve in full screen goes through the gallery function')
    check(await p.evaluate(() => document.querySelector('.gr-count')?.textContent) === '1 of 2', 'and the viewer moves on to the next photo')
    await p.keyboard.press('Escape')
    await wait(200)
    check(!(await p.evaluate(() => document.querySelector('.gr-view'))), 'Escape closes the viewer')
    check(p.errors.length === 0, `no page errors in the queue: ${p.errors.join(' | ')}`)
    await p.close()

    // Phones: two across, the viewer stacks, nothing sideways.
    p = await open('/admin-shell/gallery', '&gallery=1&gallerycontact=1&guest=1', 390, 844)
    await wait(600)
    await p.evaluate(() => document.querySelector('.gr-card__img').click())
    await wait(300)
    check(!(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) && await p.evaluate(() => Boolean(document.querySelector('.gr-view'))), 'the queue and the viewer fit a phone')
    await p.close()
}
