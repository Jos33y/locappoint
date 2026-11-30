export default async ({ browser, url, check, only }) => {
    const SCREENS = [
      ['phone-320', 320, 568, true], ['phone-360', 360, 740, true], ['phone-390', 390, 844, true],
      ['tab-768', 768, 1024, true], ['tab-820', 820, 1180, true], ['tab-1024', 1024, 768, true], ['tab-1180', 1180, 820, true], ['tab-1366', 1366, 1024, true],
      ['lap-1280x551', 1280, 551, false], ['lap-1366x630', 1366, 630, false], ['lap-1536x660', 1536, 660, false], ['lap-1470x830', 1470, 830, false],
      ['lap-1272x588', 1272, 588, false], ['lap-1280x720', 1280, 720, false], ['lap-1280x800', 1280, 800, false], ['lap-1440x900', 1440, 900, false], ['lap-1920x1080', 1920, 1080, false],
    ]
    const PAGES = ['/portal', '/portal/calendar', '/portal/bookings', '/portal/page', '/portal/services', '/portal/hours', '/portal/team', '/portal/channels', '/portal/insights', '/portal/reviews', '/portal/invite', '/portal/settings', '/portal/help', '/portal/support', '/portal/start', '/portal/gallery']
    // ownerfix1: the laptops people bring. 1280 x 551 is a 13 inch laptop at 150% with the browser's bars,
    // 1366 x 630 and 1536 x 660 common Windows laptops, 1470 x 830 a 13 inch MacBook Air.
    const QUICK = ['phone-320', 'phone-390', 'tab-1024', 'lap-1280x551', 'lap-1272x588']
    const chosen = SCREENS.filter(([name]) => (only === 'quick' ? QUICK.includes(name) : !only || name.includes(only)))
    const runScreen = async ([name, w, h, touch]) => {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch && w < 1024 })
      for (const path of PAGES) {
        await page.goto(`${url}/?path=${encodeURIComponent(path)}`, { waitUntil: 'networkidle0' })
        await page.waitForFunction(() => document.querySelector('.biz-shell') && !document.querySelector('[aria-busy="true"]'), { timeout: 15000 }).catch(() => {})
        await page.waitForFunction(() => {
          const bp = document.querySelector('.biz-bp')
          return !bp || innerWidth < 1272 || bp.classList.contains('is-wide')
        }, { timeout: 5000 }).catch(() => {})
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
        const tag = `${name} ${path}`
        const r = await page.evaluate(() => {
          const q = (s) => document.querySelector(s)
          const box = (el) => el && el.getBoundingClientRect()
          const side = q('.biz-sidebar')
          const sideOn = side && getComputedStyle(side).display !== 'none'
          const nav = q('.biz-sidebar__nav')
          const dots = [...document.querySelectorAll('.biz-sidebar *')].filter((el) => getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 0.5).map((el) => el.textContent.trim())
          const rows = [...document.querySelectorAll('.biz-sidebar .biz-navlink, .biz-account__btn')].map((el) => ({ t: el.textContent.trim(), b: el.getBoundingClientRect().bottom, top: el.getBoundingClientRect().top, h: el.getBoundingClientRect().height }))
          const hub = q('.biz-hubnav__track')
          const tabs = [...document.querySelectorAll('.biz-hubnav__tab')].map((el) => { const l = el.querySelector('.biz-hubnav__label'); const b = el.getBoundingClientRect(); return { t: l.textContent, trunc: l.scrollWidth > l.clientWidth + 0.5, h: b.height, r: b.right, l: b.left, active: el.classList.contains('active') } })
          const activeRows = [...document.querySelectorAll('.biz-sidebar .biz-navlink.active')].map((el) => el.textContent.trim())
          return {
            vw: innerWidth, vh: innerHeight, docW: document.documentElement.scrollWidth,
            sideOn, navScroll: nav ? nav.scrollHeight - nav.clientHeight : 0, rows, dots,
            hub: hub && { l: box(hub).left, r: box(hub).right, w: box(hub).width, h: box(hub).height, scroll: hub.scrollWidth > hub.clientWidth + 1 },
            tabs, activeRows, path: window.__path,
            acctCurrent: q('.biz-account__btn')?.classList.contains('is-current'),
            sh: q('.biz-sh') && {
              small: [...document.querySelectorAll('.biz-sh button, .biz-sh a.ui-btn, .biz-sh [role=switch]')].filter((b) => !b.classList.contains('biz-sched__day')).filter((b) => { const hit = b.classList.contains('biz-sched__switch') && getComputedStyle(b, '::before').content !== 'none' ? 16 : 0; const h = (b.getAttribute('role') === 'switch' && b.closest('.ui-switchrow') ? b.closest('.ui-switchrow') : b).getBoundingClientRect().height + hit; return h > hit && h < (b.closest('.ui-seg') && b.closest('.ui-seg').getBoundingClientRect().height >= 44 ? 38 : 44) }).map((b) => `${b.textContent.trim() || b.getAttribute('aria-label') || b.className} ${Math.round(b.getBoundingClientRect().height)}`),
              days: (() => { const rs = [...document.querySelectorAll('.biz-sched__day')].map((b) => b.getBoundingClientRect()); return { min: rs.length ? Math.min(...rs.map((r) => r.width)) : 999, rows: new Set(rs.map((r) => Math.round(r.top))).size } })(),
              spill: [...document.querySelectorAll('.biz-sh__column > *, .biz-sched__card, .biz-svc__item')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className),
            },
            bp: q('.biz-bp') && {
              wide: q('.biz-bp').classList.contains('is-wide'),
              phone: q('.biz-bp__preview .ui-phone') && (() => { const b = q('.biz-bp__preview .ui-phone').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, w: b.width } })(),
              cards: [...document.querySelectorAll('.biz-bp__card, .biz-bp__link')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.id || c.className),
              small: [...document.querySelectorAll('.biz-bp button, .biz-bp a.ui-btn, .biz-bp [role=switch]')].filter((b) => !b.closest('.lc-pub--preview') && !b.closest('.ui-sheet')).filter((b) => { const h = (b.getAttribute('role') === 'switch' ? b.closest('.ui-switchrow') : b).getBoundingClientRect().height; return h > 0 && h < 44 }).map((b) => `${b.textContent.trim() || b.getAttribute('aria-label') || b.className} ${Math.round(b.getBoundingClientRect().height)}`),
              url: (() => { const u = q('.biz-bp__url'); const card = q('.biz-bp__link'); return u.getBoundingClientRect().right <= card.getBoundingClientRect().right })(),
            },
          }
        })
        check(r.docW <= r.vw, `${tag} horizontal overflow ${r.docW} > ${r.vw}`)
        const inHub = ['/portal/page', '/portal/services', '/portal/hours', '/portal/team', '/portal/gallery', '/portal/channels', '/portal/insights', '/portal/reviews', '/portal/invite'].includes(path)
        // nav1: tabs show under 1024, and on laptops too short to list a hub's pages in the sidebar (under 720).
        const tabsWanted = inHub && (w < 1024 || r.vh < 720)
        const tabsShown = Boolean(r.hub) && r.hub.w > 0
        check(tabsShown === tabsWanted, `${tag} hub tabs shown ${tabsShown}, wanted ${tabsWanted}`)
        if (tabsShown) {
          check(r.hub.l >= 0 && r.hub.r <= r.vw, `${tag} hub track off screen ${r.hub.l}-${r.hub.r}`)
          for (const t of r.tabs) {
            check(!t.trunc, `${tag} tab label truncated ${t.t}`)
            // On a narrow phone the track scrolls sideways: every tab is reachable, the open one is in view.
            if (!r.hub.scroll || t.active) check(t.r <= r.hub.r + 0.5 && t.l >= r.hub.l - 0.5, `${tag} tab outside track ${t.t}`)
            // craft3: a tab is a segment; the switch it sits in is the 44 touch row.
            if (touch) check(r.hub.h >= 44 && t.h >= 38, `${tag} touch tab ${t.t} ${t.h}px in a ${r.hub.h}px switch`)
          }
          check(r.tabs.filter((t) => t.active).length === 1, `${tag} one active tab`)
        }
        if (r.sh) {
          check(r.sh.spill.length === 0, `${tag} content spills ${r.sh.spill}`)
          if (touch) check(r.sh.small.length === 0, `${tag} small touch targets ${r.sh.small}`)
          if (r.sh.days.min !== 999) {
            check(r.sh.days.rows === 1, `${tag} day buttons wrap`)
            check(r.sh.days.min >= 32, `${tag} day buttons too small ${r.sh.days.min}`)
          }
        }
        if (r.bp) {
          check(r.bp.cards.length === 0, `${tag} card overflow ${r.bp.cards}`)
          check(r.bp.url, `${tag} link spills out of its card`)
          if (touch) check(r.bp.small.length === 0, `${tag} small touch targets ${r.bp.small}`)
          if (r.bp.phone) check(r.bp.phone.top >= 0 && r.bp.phone.bottom <= r.vh, `${tag} preview phone clipped ${JSON.stringify(r.bp.phone)}`)
          if (w >= 1272) check(r.bp.wide, `${tag} expected the rail beside the form`)
        }
        if (w >= 1024) {
          check(r.sideOn, `${tag} sidebar shown`)
          check(r.navScroll <= 0, `${tag} nav scrolls by ${r.navScroll}px`)
          check(r.dots.length === 0, `${tag} sidebar text cut with dots: ${r.dots.join(', ')}`)
          for (const row of r.rows) check(row.b <= r.vh && row.top >= 0, `${tag} row off screen ${row.t} ${row.b}`)
          const labels = r.rows.map((x) => x.t)
          for (const need of ['Today', 'Calendar', 'Your business', 'Money', 'Grow', 'Help']) check(labels.some((x) => x.startsWith(need)), `${tag} missing ${need}`)
          const expectHub = path in { '/portal/page': 1, '/portal/services': 1, '/portal/hours': 1, '/portal/team': 1, '/portal/gallery': 1 } ? 'Your business' : ['/portal/insights', '/portal/payments'].includes(path) ? 'Money' : ['/portal/channels', '/portal/reviews', '/portal/invite', '/portal/verified'].includes(path) ? 'Grow' : ['/portal/help', '/portal/support'].includes(path) ? 'Help' : null
          if (expectHub) check(r.activeRows.includes(expectHub) && r.activeRows.length === 1, `${tag} active rows ${r.activeRows}`)
          if (path === '/portal') check(r.activeRows.join() === 'Today', `${tag} active rows ${r.activeRows}`)
          check(r.acctCurrent === (path === '/portal/settings'), `${tag} account current ${r.acctCurrent}`)
        } else {
          check(!r.sideOn, `${tag} sidebar hidden`)
        }
      }
      if (w >= 1024) {
        await page.goto(`${url}/?path=/portal/services`, { waitUntil: 'networkidle0' })
        await page.click('.biz-account__btn')
        await new Promise((r) => setTimeout(r, 250))
        const m = await page.evaluate(() => {
          const menu = document.querySelector('.biz-acctmenu').getBoundingClientRect()
          const btn = document.querySelector('.biz-account__btn').getBoundingClientRect()
          const items = [...document.querySelectorAll('.biz-acctmenu [role=menuitem]')].map((el) => el.textContent.trim())
          return { top: menu.top, bottom: menu.bottom, left: menu.left, right: menu.right, btnTop: btn.top, items, focus: document.activeElement.textContent.trim(), vh: innerHeight }
        })
        check(m.top >= 0 && m.bottom <= m.btnTop, `${name} menu placement ${JSON.stringify(m)}`)
        check(m.items.join('|') === 'Settings|Switch to Booking|Sign out', `${name} menu items ${m.items}`)
        check(m.focus === 'Settings', `${name} menu first focus ${m.focus}`)
      }
      check(errors.length === 0, `${name} page errors ${errors}`)
      await page.close()
    }
    const queue = [...chosen]
    const worker = async () => {
      while (queue.length) await runScreen(queue.shift())
    }
    // Up to four screens at once, fewer on a small machine so no browser waits past its timeout.
    const lanes = Math.max(1, Math.min(4, Math.floor((await import('node:os')).cpus().length / 2) + 1))
    await Promise.all(Array.from({ length: Math.min(lanes, queue.length) }, worker))
}
