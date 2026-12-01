// onboard1: setup asks where the business is without guessing. Only the country is filled in; the state
// or district and the town are the owner's. The street address sits on the first step and picking a
// suggestion pins the business on the map; "I'm at the shop now" is the other way. A business that only
// goes to clients never shows its street. Suggestions come from our own /api/address.

import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { settle } from './settle.mjs'

export default async ({ browser, url, check, root }) => {
    const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
    const SUGGEST = { results: [{ line: 'Rua dos Anjos 42', full: 'Rua dos Anjos 42, 1150-039 Lisboa', lat: 38.724, lng: -9.135 }] }
    const open = async (route, extra = '', vw = 390, vh = 844, geo = null) => {
        const page = await browser.newPage()
        page.errors = []
        page.on('pageerror', (e) => page.errors.push(e.message))
        page.asked = []
        await page.setRequestInterception(true)
        page.on('request', (req) => {
            if (req.url().includes('/api/address')) { page.asked.push(req.url()); req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(SUGGEST) }); return }
            req.continue()
        })
        if (geo) {
            await page.browserContext().overridePermissions(url, ['geolocation'])
            await page.setGeolocation(geo)
        }
        await page.setViewport({ width: vw, height: vh, isMobile: vw < 1024, hasTouch: vw < 1024 })
        await page.goto(`${url}/?path=${encodeURIComponent(route)}${extra}`, { waitUntil: 'networkidle0' })
        await settle(page, 300)
        return page
    }
    const start = (p) => p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === "Let's start")?.click())
    const pickers = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lc-setup .ui-field')].map((f) => [f.querySelector('.ui-field__label, label')?.textContent.replace('optional', '').trim(), (f.querySelector('.ui-picker-trigger')?.textContent || f.querySelector('input')?.value || '').trim()]).filter(([k]) => k)))
    const rpcs = (p, name) => p.evaluate((n) => window.__calls.filter((c) => c[0] === 'rpc' && c[1] === n).map((c) => c[2]), name)

    // Only the country is filled in, for a Lisbon visitor and for a visitor from Nigeria.
    for (const [city, country, word] of [['lisbon', 'Portugal', 'District'], ['lagos', 'Nigeria', 'State']]) {
        const p = await open('/portal/setup', `&newowner=1&city=${city}`)
        await start(p); await wait(700)
        const f = await pickers(p)
        check(f.Country === country, `${city}: the country is filled in: ${f.Country}`)
        check(/^Choose your (district|state)$/.test(f[word] || ''), `${city}: the ${word.toLowerCase()} is the owner's to pick: ${f[word]}`)
        check(!('Municipality' in f) && !('Town or city' in f), `${city}: no town before the ${word.toLowerCase()}`)
        await p.close()
    }

    // Picking a district does not pick a municipality.
    let p = await open('/portal/setup', '&newowner=1&city=lisbon')
    await start(p); await wait(700)
    await p.evaluate(() => [...document.querySelectorAll('.lc-setup .ui-field')].find((f) => /District/.test(f.textContent)).querySelector('.ui-picker-trigger').click())
    await wait(400)
    await p.evaluate(() => [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.trim() === 'Lisboa')?.click())
    await wait(400)
    const afterDistrict = await pickers(p)
    check(afterDistrict.District === 'Lisboa' && afterDistrict.Municipality === 'Choose your municipality', `the municipality waits for the owner: ${JSON.stringify(afterDistrict)}`)

    // The street address is on the first step; a suggestion pins the business there.
    check(await p.evaluate(() => Boolean([...document.querySelectorAll('.lc-setup .ui-field')].find((f) => /Street address/.test(f.textContent)))), 'the street address is on the first step')
    await p.focus('.biz-address input')
    await p.keyboard.type('Rua dos Anjos 42', { delay: 20 })
    await wait(900)
    check(p.asked.length > 0 && p.asked.every((u) => /\/api\/address\?/.test(u) && /country=PT/.test(u)), `suggestions come from our own server, inside the country: ${p.asked[0]}`)
    await p.evaluate(() => document.querySelector('.biz-address__option')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    await wait(300)
    check(await p.evaluate(() => document.querySelector('.lc-setup__picked')?.textContent.includes('On the map at Rua dos Anjos 42, 1150-039 Lisboa')), 'picking it puts the business on the map there')
    check(await p.evaluate(() => document.querySelector('.biz-address input').value) === 'Rua dos Anjos 42, 1150-039 Lisboa', 'and fills in the address')
    await p.evaluate(() => document.querySelector('.biz-address input').focus())
    await p.keyboard.type(' 2')
    await wait(300)
    check(await p.evaluate(() => !document.querySelector('.lc-setup__picked')), 'typing over it takes the pin away, so it never points at an old address')
    check(p.errors.length === 0, `no page errors: ${p.errors.join(' | ')}`)
    await p.close()

    // A business going back to step 1: the address saves with the details, the pin with it.
    p = await open('/portal/setup', '&setup=1&city=lisbon', 390, 844, { latitude: 38.7205, longitude: -9.1360, accuracy: 20 })
    for (let i = 0; i < 3; i++) { await p.evaluate(() => [...document.querySelectorAll('.lc-setup__foot button')].find((b) => /Back/.test(b.textContent))?.click()); await wait(500) }
    check(!(await p.evaluate(() => Boolean([...document.querySelectorAll('.lc-setup .ui-field')].find((f) => /^Address/.test(f.textContent))))), 'step 1 has no second address field')
    await p.evaluate(() => [...document.querySelectorAll('.lc-setup .lc-place-picked__change')].find((b) => /Change/.test(b.textContent))?.click())
    await wait(200)
    await p.evaluate(() => [...document.querySelectorAll('.lc-setup__pin button')].find((b) => /at the shop now/.test(b.textContent))?.click())
    await wait(800)
    check(await p.evaluate(() => /where you are now/.test(document.querySelector('.lc-setup__picked')?.textContent || '')), "I'm at the shop now pins where the phone is")
    await p.evaluate(() => [...document.querySelectorAll('.lc-setup__foot button')].find((b) => /Continue/.test(b.textContent))?.click())
    await wait(1200)
    const pinned = await rpcs(p, 'set_my_shop_spot')
    check(pinned.length === 1 && Math.abs(pinned[0].p_lat - 38.7205) < 0.001 && Math.abs(pinned[0].p_lng + 9.136) < 0.001, `the pin saves with the details: ${JSON.stringify(pinned)}`)
    const saved = await p.evaluate(() => window.__calls.filter((c) => c[0] === 'update' && c[1] === 'businesses').map((c) => c[2]).pop())
    check(saved && 'address' in saved, `the address saves on the first step: ${JSON.stringify(saved)}`)
    await p.close()

    // The last step has no address any more.
    p = await open('/portal/setup', '&setup=1&city=lisbon')
    check(await p.evaluate(() => !document.querySelector('.lc-setup .biz-address') && !document.querySelector('.lc-setup .biz-pin')), 'the last step is photos and words only')
    await p.close()

    // Business page: a picked address is offered as the pin first.
    p = await open('/portal/page')
    await p.evaluate(() => { const i = document.querySelector('.biz-address input'); i.focus(); i.select() })
    await p.keyboard.type('Rua dos Anjos 42', { delay: 20 })
    await wait(900)
    await p.evaluate(() => document.querySelector('.biz-address__option')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    await wait(300)
    const offers = await p.evaluate(() => [...document.querySelectorAll('.biz-pin button')].map((b) => b.textContent.trim()))
    check(/Pin at this address|Move the pin to this address/.test(offers[0] || '') && offers.includes("I'm at the shop now"), `the page offers the picked address first: ${offers.join(', ')}`)
    await p.evaluate(() => document.querySelector('.biz-pin button').click())
    await wait(600)
    check((await rpcs(p, 'set_my_shop_spot')).some((a) => a.p_lat === 38.724 && a.p_lng === -9.135), 'and pins it there')
    await p.close()

    // A business that only goes to clients shows no street and no Directions.
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1')
    check(await p.evaluate(() => [...document.querySelectorAll('a')].some((a) => a.textContent.trim() === 'Get directions')), 'a business clients come to has Directions')
    await p.close()
    p = await open('/femtos-barbearia', '&guest=1&nobiz=1&visitsonly=1')
    check(await p.evaluate(() => ![...document.querySelectorAll('a')].some((a) => a.textContent.trim() === 'Get directions') && !document.body.innerText.includes('Rua')), 'a business that only goes to clients keeps its street private')
    await p.close()

    // setup2: the setup screens themselves. Two quiet actions at the top, the step in words, the preview
    // never naming a city the business is not in, the live address keeping its arrow.
    p = await open('/portal/setup', '&newowner=1&city=lisbon')
    await start(p); await wait(700)
    const top = await p.evaluate(() => [...document.querySelectorAll('.lc-setup__top .ui-btn')].map((b) => ({ t: b.textContent.trim(), bg: getComputedStyle(b).backgroundColor, h: Math.round(b.getBoundingClientRect().height) })))
    check(top.length === 2 && top.every((b) => b.bg === 'rgba(0, 0, 0, 0)') && top[0].h === top[1].h, `Preview and Finish later are two quiet actions of one height: ${JSON.stringify(top)}`)
    check(await p.evaluate(() => !/mono/i.test(getComputedStyle(document.querySelector('.ui-stepper__count')).fontFamily)), 'the step count is in the body face')
    await p.evaluate(() => [...document.querySelectorAll('.lc-setup__top .ui-btn')].find((b) => /Preview/.test(b.textContent)).click())
    await wait(700)
    const preview = await p.evaluate(() => document.querySelector('.ui-sheet')?.innerText || '')
    check(preview.length > 0 && !/Porto/.test(preview), `before a town is picked the preview names no city: ${preview.slice(0, 160)}`)
    await p.close()
    p = await open('/portal/setup', '&setup=1&city=lisbon')
    await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Go live')?.click())
    await wait(1300)
    const live = await p.evaluate(() => { const t = document.querySelector('.lc-live__tail'); const a = t?.querySelector('svg'); const r = t?.getBoundingClientRect(); return t && a ? { nowrap: getComputedStyle(t).whiteSpace === 'nowrap', same: Math.abs(a.getBoundingClientRect().top + a.getBoundingClientRect().height / 2 - (r.top + r.height / 2)) < 4 } : null })
    check(live && live.nowrap && live.same, `the live address keeps its arrow on its last line: ${JSON.stringify(live)}`)
    await p.close()

    // The server: the address lookup and the page's public data.
    const address = await import(pathToFileURL(path.join(root, 'server', 'address.mjs')).href)
    const features = [
        { properties: { countrycode: 'PT', street: 'Rua dos Anjos', housenumber: '42', postcode: '1150-039', city: 'Lisboa' }, geometry: { coordinates: [-9.135, 38.724] } },
        { properties: { countrycode: 'ES', street: 'Calle Mayor', city: 'Madrid' }, geometry: { coordinates: [-3.7, 40.4] } },
        { properties: { countrycode: 'PT', street: 'Rua dos Anjos', housenumber: '42', postcode: '1150-039', city: 'Lisboa' }, geometry: { coordinates: [-9.135, 38.724] } },
    ]
    const shaped = address.shape(features, 'PT')
    check(shaped.length === 1 && shaped[0].full === 'Rua dos Anjos 42, 1150-039 Lisboa' && shaped[0].lat === 38.724, `answers stay in the country, once each, with their spot: ${JSON.stringify(shaped)}`)
    let calls = 0
    const fake = async () => { calls += 1; return { ok: true, json: async () => ({ features }) } }
    await address.lookUp({ q: 'Rua dos Anjos 42', country: 'PT', near: 'Lisboa' }, fake)
    await address.lookUp({ q: 'rua dos anjos 42', country: 'PT', near: 'Lisboa' }, fake)
    check(calls === 1, 'the same question is answered from what we kept')
    check((await address.lookUp({ q: 'Ru', country: 'PT' }, fake)).results.length === 0 && address.cleanQuery('Rua <script>') === 'Rua script', 'short or odd input asks nothing')
    const seo = await import(pathToFileURL(path.join(root, 'server', 'seo.mjs')).href)
    check(seo.hasDoor([{ modes: ['at_business', 'at_client'] }]) && !seo.hasDoor([{ modes: ['at_client'] }, { modes: ['online'] }]) && seo.hasDoor([{ modes: null }]), 'a business has a door unless every service is at the client or online')
}
