import cover from '../fixtures/cover.jpg'

const today = new Date()
const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(today)
const dk = (n) => { const [y, m, d] = key.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` }

export const DATA = {
  businesses: [{ id: 'b1', user_id: 'u1', business_name: 'Femtos Barbearia', slug: 'femtos-barbearia', timezone: 'Europe/Lisbon', is_active: true, launched_at: '2026-09-25T10:00:00Z', city: 'Lisbon', country: 'PT', market: 'porto', neighbourhood: 'Arroios', category: 'barbershop', category_detail: null, phone: '+351912345678', whatsapp: '+351912345678', description: 'Classic cuts and hot towel shaves in Arroios.', address: 'Rua Morais Soares 12', logo_url: null, banner_url: cover }],
  business_members: [{ id: 'm1', user_id: 'u1', business_id: 'b1', role: new URLSearchParams(window.location.search).get('staff') === '1' ? 'staff' : 'owner', display_name: 'Miles Farra', status: 'active', is_bookable: true, sort_order: 0 }],
  services: [
    { id: 's1', business_id: 'b1', service_name: 'Haircut', duration_minutes: 30, price: 18, is_active: true, sort_order: 0 },
    { id: 's2', business_id: 'b1', service_name: 'Beard trim', duration_minutes: 20, price: 12, is_active: true, sort_order: 1 },
  ],
  availability: [1, 2, 3, 4, 5, 6].map((d) => ({ id: `a${d}`, business_id: 'b1', staff_id: null, day_of_week: d, start_time: '09:00:00', end_time: '19:00:00' })),
  appointments: [
    { id: 'p1', business_id: 'b1', staff_id: 'm1', service_id: 's1', appointment_date: key, appointment_time: '10:00:00', duration_minutes: 30, status: 'confirmed', source: 'online', client_name: 'Jameson', client_phone: '', client_email: '', notes: '', services: { service_name: 'Haircut', price: 18 } },
    { id: 'p2', business_id: 'b1', staff_id: 'm1', service_id: 's2', appointment_date: key, appointment_time: '15:00:00', duration_minutes: 20, status: 'pending', source: 'online', client_name: 'Rui', client_phone: '', client_email: '', notes: '', services: { service_name: 'Beard trim', price: 12 } },
  ],
  time_blocks: [],
  my_appointments: [],
  profiles: [{ id: 'u1', full_name: 'Miles Farra', email: 'milesfarra@gmail.com' }],
  users: [{ id: 'u1', full_name: 'Miles Farra', email: 'milesfarra@gmail.com' }],
  support_tickets: [],
  inbox: [
    { id: 'i1', user_id: 'u1', audience: 'business', kind: 'booking_new', appointment_id: 'p1', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 5 * 60000).toISOString(), payload: { client_name: 'Jameson', service_name: 'Haircut', duration_minutes: 30, price: 18, country: 'PT', date: key, time: '10:00' } },
    { id: 'i2', user_id: 'u1', audience: 'business', kind: 'booking_request', appointment_id: 'p2', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 50 * 60000).toISOString(), payload: { client_name: 'Rui', service_name: 'Beard trim', duration_minutes: 20, price: 12, country: 'PT', date: key, time: '15:00', moved_from: `${key}T11:30` } },
    { id: 'i4', user_id: 'u1', audience: 'client', kind: 'visit_followup', appointment_id: 'c3', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 20 * 60000).toISOString(), payload: { business_name: 'Femtos Barbearia', service_name: 'Haircut', staff_name: 'Miles Farra', price: 18, country: 'PT', date: dk(-1), time: '10:00', suggested_date: dk(2), gap_days: 28 } },
    { id: 'i3', user_id: 'u1', audience: 'business', kind: 'booking_cancelled', appointment_id: null, business_id: 'b1', read_at: '2026-09-01T10:00:00Z', created_at: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12).toISOString(), payload: { client_name: 'Ana Maria dos Santos Ferreira', service_name: 'Haircut and beard trim with hot towel', duration_minutes: 75, price: 30, country: 'PT', date: key, time: '17:45', moved_from: `${key}T09:00` } },
  ],
}

// Account deletion: an owner, an owner with clients still to come (?deleteblock=1), or a client (?nobiz=1).
const deletionCheck = () => ({
  businesses: quiet('nobiz') ? [] : [{ id: 'b1', name: 'Femtos Barbearia', upcoming: quiet('deleteblock') ? 3 : 0 }],
  client_upcoming: quiet('nobiz') ? 1 : 0,
  staff_of: [],
})

// What reminders did: ?noreminders=1 for a business before its first reminded visit, ?fewreminders=1 for too few to compare.
const reminderEffect = () => {
  if (quiet('noreminders')) return { reminded: 0, reminded_came: 0, reminded_no_show: 0, reminded_value: 0, other: 0, other_no_show: 0, saved_estimate: null }
  if (quiet('fewreminders')) return { reminded: 4, reminded_came: 4, reminded_no_show: 0, reminded_value: 72, other: 2, other_no_show: 1, saved_estimate: null }
  return { reminded: 24, reminded_came: 22, reminded_no_show: 1, reminded_value: 410, other: 12, other_no_show: 3, saved_estimate: 36 }
}

// Last week's statement, or ?nostatement=1 for a week with no visits.
const weekStatement = (back) => {
  const empty = quiet('nostatement')
  const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7 * (back || 1))
  const key = (d) => new Intl.DateTimeFormat('en-CA').format(d)
  const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 6)
  return { from: key(monday), to: key(sunday), country: 'PT', online: { count: empty ? 0 : 12, value: empty ? 0 : 286.5 }, added: { count: empty ? 0 : 4, value: empty ? 0 : 72 }, fee: empty ? 0 : 10.71, due: 0, beta: true, weeks_back: back || 1, older: (back || 1) < 3 }
}

// A believable Insights answer for any period, or a brand-new business with ?noinsights=1.
const insights = (days) => {
  const quiet = new URLSearchParams(window.location.search).get('noinsights') === '1'
  const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return new Intl.DateTimeFormat('en-CA').format(d) }
  const daily = Array.from({ length: days }, (_, i) => {
    const n = days - 1 - i
    const bookings = quiet ? 0 : [3, 5, 0, 4, 6, 8, 2][n % 7]
    return { day: `${back(n)}T00:00:00`, bookings, earned: bookings * 16 }
  })
  const sum = (k) => daily.reduce((s, d) => s + d[k], 0)
  const period = (scale) => quiet
    ? { earned: 0, earned_count: 0, bookings: 0, no_shows: 0, no_show_value: 0, cancelled_by_client: 0, cancelled_by_business: 0, clients: 0, new_clients: 0, views: 0, starts: 0, times: 0, booked_online: 0, booked_counted: 0 }
    : { earned: Math.round(sum('earned') * scale), earned_count: Math.round(sum('bookings') * scale), bookings: Math.round(sum('bookings') * scale), no_shows: 1, no_show_value: 18, cancelled_by_client: 2, cancelled_by_business: 1, clients: Math.round(sum('bookings') * 0.7), new_clients: Math.round(sum('bookings') * 0.3), views: 60 * days, starts: 14 * days, times: 9 * days, booked_online: 4 * days, booked_counted: 4 * days }
  return {
    days, from: back(days - 1), today: key, country: 'PT', counting_since: quiet ? null : back(days - 1),
    current: period(1), previous: period(0.8),
    ahead: quiet ? { count: 0, value: 0 } : { count: 11, value: 196 },
    daily,
    sources: quiet ? [] : [['instagram', 34], ['whatsapp', 12], ['direct', 8], ['google', 4], ['locappoint', 2]].map(([source, v]) => ({ source, views: v * days })),
    mobile_views: quiet ? 0 : 48 * days,
    hours: { open: 9, close: 19 },
    busiest: quiet ? [] : [[1, 10, 2], [2, 11, 3], [3, 17, 4], [4, 18, 6], [5, 17, 8], [5, 18, 9], [6, 10, 12], [6, 11, 10], [6, 12, 7], [2, 15, 1]].map(([dow, hour, bookings]) => ({ dow, hour, bookings })),
    services: quiet ? [] : [{ name: 'Haircut', bookings: 21, value: 378 }, { name: 'Beard trim', bookings: 9, value: 108 }, { name: 'Haircut and beard trim with hot towel finish', bookings: 4, value: 120 }],
    lead_hours: quiet ? null : 41,
  }
}

// The client side: a regular at Femtos who comes every four weeks, and one place whose service is gone.
const femtos = () => ({ ...DATA.businesses[0], auto_confirm: true, cancel_cutoff_minutes: 0 })
const haircut = { id: 's1', service_name: 'Haircut', duration_minutes: 30, price: 18 }
const trim = { id: 's2', service_name: 'Beard trim', duration_minutes: 20, price: 12 }
const rhythm = () => ({
  visits: 3, last_date: dk(-1), recent: [dk(-57), dk(-29), dk(-1)], gap_days: 28, due_date: dk(10), suggested_date: dk(10), today: key, upcoming: null,
  last: { appointment_id: 'c3', date: dk(-1), service: { ...haircut, active: true }, staff_id: 'm2', staff_name: 'Rita', staff_count: 2, addon_ids: new URLSearchParams(window.location.search).get('extras') === '1' ? ['s2'] : null },
})
const nove = { id: 'b2', business_name: 'Studio Nove', slug: 'studio-nove', timezone: 'Europe/Lisbon', city: 'Porto', country: 'PT', category: 'nails', category_detail: null, logo_url: null, banner_url: null, auto_confirm: false, cancel_cutoff_minutes: 0 }
const past = (id, n, service, status = 'completed', extra = {}) => ({
  id, service_id: service?.id || null, appointment_date: dk(n), appointment_time: '10:00:00', duration_minutes: service?.duration_minutes || 30, status,
  notes: '', price: service?.price ?? 20, cancelled_by: null, rescheduled_from: null, businesses: femtos(), services: service, ...extra,
})
DATA.my_appointments = [
  past('c1', -57, haircut, 'completed', { reviews: [{ id: 'r1', rating: 5, body: 'Best fade I have had in Lisbon.', reply: 'Thank you, see you soon.', replied_at: `${dk(-50)}T10:00:00Z`, created_at: `${dk(-56)}T10:00:00Z`, status: 'published' }] }),
  past('c2', -29, trim, 'no_show'), past('c3', -1, haircut, 'confirmed'),
  past('c5', -40, null, 'completed', { businesses: nove }),
]
// Paid online (?paidbooking=1): one ahead, paid in full; one cancelled late, half the price back.
// ?paidbooking=soon puts the paid one three hours from now, inside the free cancellation window.
const lisbonNow = (() => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return h * 60 + m })()
const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}:00`
const PAID_MONEY = { payment_status: 'paid', price: 12, client_fee: 0.49, total: 12.49, currency: 'EUR' }
const paidWhen = () => {
  if (new URLSearchParams(window.location.search).get('paidbooking') !== 'soon') return { appointment_date: dk(3), appointment_time: '11:00:00' }
  const at = Math.min(lisbonNow + 180, 1440 + 600)
  return { appointment_date: at >= 1440 ? dk(1) : key, appointment_time: hhmm(at % 1440) }
}
const PAID_ROWS = () => [
  past('pd1', 3, trim, 'confirmed', { ...PAID_MONEY, ...paidWhen(), receipts: [{ kind: 'payment', number: 'FEM-00012', token: 'r'.repeat(32) }] }),
  past('pd2', -3, trim, 'cancelled', { ...PAID_MONEY, payment_status: 'partly_refunded', cancelled_by: 'client', receipts: [{ kind: 'payment', number: 'FEM-00010', token: 'p'.repeat(32) }, { kind: 'refund', number: 'FEM-00011', token: 'q'.repeat(32) }] }),
]
if (new URLSearchParams(window.location.search).get('paidbooking')) {
  DATA.my_appointments = [...DATA.my_appointments, ...PAID_ROWS()]
  DATA.inbox = [
    { id: 'i6', user_id: 'u1', audience: 'client', kind: 'booking_confirmed', appointment_id: 'pd1', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 2 * 60000).toISOString(), payload: { business_name: 'Femtos Barbearia', service_name: 'Beard trim', price: 12, country: 'PT', date: dk(3), time: '11:00', payment_status: 'paid', total: 12.49, client_fee: 0.49, currency: 'EUR' } },
    { id: 'i7', user_id: 'u1', audience: 'business', kind: 'booking_cancelled', appointment_id: 'pd2', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 3 * 60000).toISOString(), payload: { client_name: 'Ana', service_name: 'Beard trim', duration_minutes: 20, price: 12, country: 'PT', date: dk(-3), time: '10:00', payment_status: 'paid', total: 12.49, client_fee: 0.49, currency: 'EUR', refund: 6 } },
    ...DATA.inbox,
  ]
}
const PAID_REFUNDS = { pd2: 6 }

const rebookPlaces = () => (new URLSearchParams(window.location.search).get('noplaces') === '1' ? [] : [
  { business: femtos(), rhythm: rhythm() },
  { business: nove, rhythm: { visits: 1, last_date: dk(-40), recent: [dk(-40)], gap_days: null, due_date: null, suggested_date: null, today: key, upcoming: null, last: { appointment_id: 'c5', date: dk(-40), service: { id: 's9', service_name: 'Gel nails', duration_minutes: 60, price: 30, active: false }, staff_id: null, staff_name: 'Joana', staff_count: 1 } } },
])
// ?guestpaid=1: the manage page of a booking paid online and still ahead; ?guestpaid=refunded: cancelled by the business, all of it back.
const guestPaid = () => {
  const mode = new URLSearchParams(window.location.search).get('guestpaid')
  if (!mode) return {}
  const money = { payment_status: 'paid', price: 18, client_fee: 0.49, total: 18.49, currency: 'EUR', policy: { free_hours: 24, keep_pct: 50 } }
  if (mode === 'refunded') return { ...money, appointment_date: dk(2), status: 'cancelled', cancelled_by: 'business', payment_status: 'refunded', refund: 18.49 }
  return { ...money, appointment_date: dk(3), refund: null }
}
const guestBooking0 = () => ({
  id: 'g1', status: 'confirmed', appointment_date: dk(-1), appointment_time: '10:00:00', duration_minutes: 30, price: 18, notes: '', client_name: 'Ana Guest', client_email: 'ana@guest.pt',
  cancelled_by: null, rescheduled_from: null, service_id: 's1', has_account: false, services: haircut, businesses: femtos(),
})
// chat2b: ?guestchat=1 moves the guest's booking to tomorrow, so its chat is open.
// craft1: like the real service, cancelling or moving by link changes what the link loads next.
const GUEST_CHANGES = {}
const guestBooking = () => ({ ...guestBooking0(), ...guestPaid(), ...(new URLSearchParams(window.location.search).get('guestchat') === '1' ? { appointment_date: dk(1) } : {}), ...GUEST_CHANGES })
const slots = (staff) => {
  const from = staff === 'm2' ? 14 * 60 : 9 * 60
  const out = []
  for (let m = from; m <= 18 * 60 + 30; m += 15) out.push({ slot_time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`, staff_id: staff || 'm1', staff_name: staff === 'm2' ? 'Rita' : 'Miles Farra' })
  return out
}
const lisbonToday = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return { key: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) }
}
const withoutFirstPickable = (list, date) => {
  const now = lisbonToday()
  if (date !== now.key) return list.slice(1)
  // The sheet shows today's times after now, so the first one shown falls within the hour; before
  // opening (early morning) it is the day's first time.
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const first = list.find((s) => mins(s.slot_time) > now.minutes)
  const cut = Math.max(now.minutes + 60, first ? mins(first.slot_time) : 0)
  return list.filter((s) => mins(s.slot_time) > cut)
}
const quiet = (flag) => new URLSearchParams(window.location.search).get(flag) === '1'
// Online sessions: ?online=1 offers Haircut in person or online; ?online=only offers it online only;
// ?callsoon=1: a confirmed room call 8 minutes from now (Tolu, two people), and an hour later a free
// first call on audio (Funmi). Skipped late at night, so the day never wraps.
// callfix1: ?callsoon=on puts Tolu's call 2 minutes in, and ?calllive=1 has one person in its room.
if (['1', 'on'].includes(new URLSearchParams(window.location.search).get('callsoon'))) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number)
  const at = h * 60 + m + (new URLSearchParams(window.location.search).get('callsoon') === 'on' ? -2 : 8)
  const hhmm = (x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}:00`
  if (at + 90 < 24 * 60) {
    DATA.appointments.push(
      { id: 'c1', business_id: 'b1', staff_id: 'm1', service_id: 's1', appointment_date: key, appointment_time: hhmm(at), duration_minutes: 45, status: 'confirmed', source: 'online', mode: 'online', people: 2, client_name: 'Tolu Adeyemi', client_phone: '', client_email: '', notes: '', price: 20, services: { service_name: 'Maths', price: 20, call_via: 'room', call_ways: ['video', 'audio'] } },
      { id: 'c2', business_id: 'b1', staff_id: 'm1', service_id: 's9', appointment_date: key, appointment_time: hhmm(at + 60), duration_minutes: 15, status: 'confirmed', source: 'online', mode: 'online', people: 1, client_name: 'Funmi Bello', client_phone: '', client_email: '', notes: '', price: 0, services: { service_name: 'Discovery call', price: 0, call_via: 'room', call_ways: ['audio'], is_first: true } },
    )
  }
}
// ?first=1 adds a free 15-minute call the business offers first, at the top of its page.
if (new URLSearchParams(window.location.search).get('first') === '1') {
  DATA.services.push({ id: 's9', business_id: 'b1', service_name: 'Discovery call', description: 'Plan your cut before you book', duration_minutes: 15, price: 0, is_active: true, sort_order: 2, modes: ['online'], call_via: 'room', call_ways: ['video', 'audio'], is_first: true })
}
// ?online=all makes every service online only, so the business meets clients by video call alone.
// ?onlinebooking=1 adds a confirmed online booking with its meeting link to the client's bookings.
{
  const online = new URLSearchParams(window.location.search).get('online')
  if (online) {
    DATA.services[0].modes = online === 'only' || online === 'all' ? ['online'] : ['at_business', 'online']
    if (online === 'all') DATA.services.forEach((service) => { service.modes = ['online'] })
    DATA.businesses[0].meeting_url = 'https://meet.example.com/femtos'
    // ?ownlink=1: the online service keeps the owner's own link instead of a LocAppoint room.
    if (quiet('ownlink')) DATA.services[0].call_via = 'link'
  }
  // ?home=1 offers Haircut at the shop or at the client's place, with a EUR 5 travel fee, in Porto and Matosinhos.
  if (quiet('home')) {
    DATA.services[0].modes = ['at_business', 'at_client']
    DATA.services[0].travel_fee = 5
    DATA.businesses[0].service_zones = ['Porto', 'Matosinhos']
    DATA.businesses[0].market = 'porto'
    DATA.market_zones = ['Porto', 'Vila Nova de Gaia', 'Matosinhos', 'Maia'].map((name, i) => ({ market: 'porto', name, sort_order: i }))
    // ?travel=1: the city has regions, so free times leave room to travel and Services asks where visits start.
    if (quiet('travel')) DATA.market_regions = [{ market: 'porto', code: 'centre', name: 'Centre', sort_order: 1 }]
  }
  // ?radius=1: the shop is placed in Porto and the business travels up to 10 km as well as to its areas.
  if (quiet('radius')) Object.assign(DATA.businesses[0], { lat: 41.1496, lng: -8.6109, service_radius_km: 10, place_id: 'ChIJshop00000001' })
  // ?trip=1: a visit at the client's place today in 20 minutes. The client's copy (hm2) has the
  // business on the way, about 12 min; the business's copy (tr1) has not left yet.
  if (quiet('trip')) {
    const soon = hhmm(Math.min(lisbonNow + 20, 1439))
    DATA.my_appointments = [...DATA.my_appointments, past('hm2', 0, haircut, 'confirmed', { mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12', travel_fee: 5, appointment_time: soon })]
    DATA.appointments = [...DATA.appointments, { id: 'tr1', business_id: 'b1', staff_id: 'm1', service_id: 's1', appointment_date: key, appointment_time: soon, duration_minutes: 30, status: 'confirmed', source: 'online', client_name: 'Ana', client_phone: '', client_email: '', notes: '', mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12', travel_fee: 5, services: { service_name: 'Haircut', price: 18 } }]
  }
  if (quiet('homebooking')) DATA.my_appointments = [...DATA.my_appointments, past('hm1', 2, haircut, 'confirmed', { mode: 'at_client', client_zone: 'Matosinhos', client_address: 'Rua das Flores 12', client_landmark: 'Blue door', travel_fee: 5, appointment_time: '18:00:00' })]
  if (quiet('onlinebooking')) DATA.my_appointments = [...DATA.my_appointments, past('on1', 2, { ...haircut, call_via: 'link' }, 'confirmed', { mode: 'online', meeting_url: 'https://meet.example.com/femtos', appointment_time: '18:00:00' }), past('on2', 3, { ...haircut, call_via: 'room' }, 'confirmed', { mode: 'online', appointment_time: '11:00:00' })]
}
// onboard1: ?visitsonly=1 is a business that only goes to clients' places, with a street saved.
if (quiet('visitsonly')) { DATA.services.forEach((s) => { s.modes = ['at_client'] }); DATA.businesses[0].address = DATA.businesses[0].address || 'Rua Morais Soares 12' }
// africa1: ?bizcountry=GH (any of the twenty) is a business that joined with its country alone: no town,
// no market, prices in its own currency, paid at the visit.
{
  const iso = new URLSearchParams(window.location.search).get('bizcountry')
  if (/^[A-Z]{2}$/.test(iso || '') && !['PT', 'NG'].includes(iso)) {
    const money = { GH: ['GHS', 'Africa/Accra', 'Ama Braids Studio', 'ama-braids', 'Osu, Accra'], KE: ['KES', 'Africa/Nairobi', 'Wanjiku Hair Lounge', 'wanjiku-hair', 'Kilimani, Nairobi'], CV: ['CVE', 'Atlantic/Cape_Verde', 'Barbearia Morabeza', 'barbearia-morabeza', 'Plateau, Praia'], ZW: ['USD', 'Africa/Harare', 'Tendai Cuts', 'tendai-cuts', 'Avondale, Harare'] }[iso] || ['USD', 'Africa/Harare', 'Studio', 'studio', 'Main Street']
    Object.assign(DATA.businesses[0], { country: iso, currency: money[0], timezone: money[1], business_name: money[2], slug: money[3], city: '', region: null, neighbourhood: null, market: null, address: money[4] })
    DATA.services.forEach((s, i) => { s.price = [{ GHS: 150, KES: 1500, CVE: 1200, USD: 12 }[money[0]] || 10, { GHS: 80, KES: 800, CVE: 600, USD: 6 }[money[0]] || 5][i % 2] })
  }
}
// ?group=1: Haircut takes groups of up to 4, priced per person, each person the full 30 minutes.
if (quiet('group')) Object.assign(DATA.services[0], { max_people: 4, price_per: 'person', extra_person_minutes: null })
// ?worst=1: the worst-case data from doc 29 on the public page: a long Lagos business name, a bridal
// package in naira, an 8-hour braid with a long name, a long landmark, a dark logo with no background.
if (quiet('worst')) {
  Object.assign(DATA.businesses[0], { business_name: "Adeola's Hair, Nails and Lash Studio, Lekki Phase 1", city: 'Lagos', country: 'NG', market: 'lagos', timezone: 'Africa/Lagos', currency: 'NGN', neighbourhood: 'Opposite the yellow Mobil filling station, Ikota', address: 'Plot 12, Admiralty Way, after the second roundabout, by the mosque with the green gate', banner_url: null, logo_url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#111"/></svg>') })
  Object.assign(DATA.services[0], { service_name: 'Knotless braids, waist length, with curls (bring your own hair)', duration_minutes: 480, price: 1250000 })
}
// ?place=Enugu,NG: the business sits in another city and country, with no cover photo, so its world
// pattern shows (doc 30). market is cleared: a business outside our first cities has none.
{
  const place = new URLSearchParams(window.location.search).get('place')
  if (place) {
    const [city, country] = place.split(',')
    Object.assign(DATA.businesses[0], { city, country, market: null, banner_url: null, logo_url: null, timezone: country === 'NG' ? 'Africa/Lagos' : 'Europe/Lisbon', currency: country === 'NG' ? 'NGN' : 'EUR' })
  }
}
// ?tomorrow=1: two visits tomorrow, the first at 09:00, so the evening has a tomorrow to show.
if (quiet('tomorrow')) DATA.appointments = [...DATA.appointments,
  { id: 't1', business_id: 'b1', staff_id: 'm1', service_id: 's1', appointment_date: dk(1), appointment_time: '09:00:00', duration_minutes: 30, status: 'confirmed', source: 'online', client_name: 'Ana Ferreira', client_phone: '', client_email: '', notes: '', services: { service_name: 'Haircut', price: 18 } },
  { id: 't2', business_id: 'b1', staff_id: 'm1', service_id: 's2', appointment_date: dk(1), appointment_time: '09:30:00', duration_minutes: 20, status: 'pending', source: 'online', client_name: 'Rui Costa', client_phone: '', client_email: '', notes: '', services: { service_name: 'Beard trim', price: 12 } },
]
// ?lagosareas=1: a Lagos business that goes to clients, with the city's long list of areas and three picked.
if (quiet('lagosareas')) {
  const names = ['Agege', 'Ajah', 'Alimosho', 'Apapa', 'Badagry', 'Banana Island', 'Bariga', 'Egbeda', 'Ejigbo', 'Epe', 'Festac', 'Gbagada', 'Ibeju-Lekki', 'Ikeja', 'Ikeja GRA', 'Ikorodu', 'Ikota', 'Ikoyi', 'Ilupeju', 'Isolo', 'Jakande', 'Ketu', 'Lagos Island', 'Lekki Phase 1', 'Lekki Phase 2', 'Magodo', 'Maryland', 'Mushin', 'Ogba', 'Ogudu', 'Ojo', 'Ojota', 'Okota', 'Oniru', 'Opebi', 'Oshodi', 'Sangotedo', 'Somolu', 'Surulere', 'Victoria Island', 'Yaba', 'Chevron', 'Osapa London', 'Agungi', 'Idado', 'Igbo Efon', 'Abraham Adesanya', 'Awoyaya', 'Ogombo', 'Badore', 'Ilasan', 'Jakande Estate', 'Akoka', 'Ebute Metta', 'Oyingbo', 'Ojuelegba', 'Palmgrove', 'Onipanu', 'Anthony', 'Ilupeju Estate', 'Omole Phase 1', 'Omole Phase 2', 'Berger', 'Ojodu', 'Isheri', 'Alausa', 'Allen', 'Toyin', 'Adeniyi Jones', 'Oregun', 'Ipaja', 'Iyana Ipaja', 'Dopemu']
  Object.assign(DATA.businesses[0], { city: 'Lagos', country: 'NG', market: 'lagos', timezone: 'Africa/Lagos', currency: 'NGN', service_zones: ['Lekki Phase 1', 'Ikoyi', 'Victoria Island'] })
  DATA.market_zones = names.map((name, i) => ({ market: 'lagos', name, sort_order: i }))
  DATA.services[0].modes = ['at_business', 'at_client']
  DATA.services.forEach((s, i) => { s.price = i ? 8000 : 15000 })
}
// ?fresh=1: a business on its first day, with no booking ever.
if (quiet('fresh')) DATA.appointments = []
if (quiet('demo')) DATA.businesses[0].is_demo = true
// ?joined=1: five more places in Nigeria, newest first, for Browse's "Just joined". The oldest of them
// is the one left out of the four.
if (quiet('joined')) {
  const ng = [
    ['b11', 'Fade Republic', 'barbershop', 'Ikeja', 'Lagos', 'Lagos', 1],
    ['b12', 'Osaro Braids', 'braids', 'GRA', 'Benin City', 'Edo', 2],
    ['b13', 'Nkem Nails', 'nails', 'New Haven', 'Enugu', 'Enugu', 3],
    ['b14', 'Amina Lashes', 'lashes_brows', 'Nassarawa', 'Kano', 'Kano', 4],
    ['b15', 'Bodija Cuts', 'barbershop', 'Bodija', 'Ibadan', 'Oyo', 9],
  ]
  ng.forEach(([id, name, category, locality, city, region, days], i) => {
    DATA.businesses.push({ id, business_name: name, slug: name.toLowerCase().replace(/ /g, '-'), timezone: 'Africa/Lagos', is_active: true, city, country: 'NG', market: 'ng', region, locality, neighbourhood: locality, category, category_detail: null, currency: 'NGN', banner_url: null, logo_url: null, created_at: new Date(Date.now() - days * 86400000).toISOString() })
    DATA.services.push({ id: `s${id}`, business_id: id, service_name: 'Haircut', duration_minutes: 30, price: 8000 + i * 1000, is_active: true, sort_order: 0 })
    ;[0, 1, 2, 3, 4, 5, 6].forEach((d) => DATA.availability.push({ id: `a${id}${d}`, business_id: id, staff_id: null, day_of_week: d, start_time: '08:00:00', end_time: '20:00:00' }))
  })
}
// city1: ?lagoscity=1, Lagos with three barbershops and a braider live, one demo and one with nothing
// to book: the city page and the barbers page publish, braids stays below three.
if (quiet('lagoscity')) {
  const lagos = [
    ['b21', 'Fade Republic', 'barbershop', 'Ikeja', 1, true],
    ['b22', 'Yaba Cuts', 'barbershop', 'Yaba', 2, true],
    ['b23', 'Island Grooming Lounge', 'barbershop', 'Lekki Phase 1', 3, true],
    ['b24', 'Tolu Braids', 'braids', 'Surulere', 4, true],
    ['b25', 'Empty Chair', 'barbershop', 'Ikoyi', 5, false],
  ]
  lagos.forEach(([id, name, category, area, days, bookable], i) => {
    DATA.businesses.push({ id, business_name: name, slug: name.toLowerCase().replace(/ /g, '-'), timezone: 'Africa/Lagos', is_active: true, city: 'Lagos', country: 'NG', market: 'lagos', region: 'Lagos', locality: area, neighbourhood: area, category, category_detail: null, currency: 'NGN', banner_url: null, logo_url: null, created_at: new Date(Date.now() - days * 86400000).toISOString() })
    if (bookable) DATA.services.push({ id: `s${id}`, business_id: id, service_name: 'Haircut', duration_minutes: 30, price: 3000 + i * 1000, is_active: true, is_addon: false, sort_order: 0 })
    ;[0, 1, 2, 3, 4, 5, 6].forEach((d) => DATA.availability.push({ id: `a${id}${d}`, business_id: id, staff_id: null, day_of_week: d, start_time: '08:00:00', end_time: '20:00:00' }))
  })
  DATA.businesses.push({ id: 'b26', business_name: 'Demo Barbers Lagos', slug: 'demo-barbers-lagos', timezone: 'Africa/Lagos', is_active: true, is_demo: true, city: 'Lagos', country: 'NG', market: 'lagos', neighbourhood: 'Yaba', category: 'barbershop', currency: 'NGN', created_at: new Date().toISOString() })
  DATA.services.push({ id: 'sb26', business_id: 'b26', service_name: 'Haircut', duration_minutes: 30, price: 2000, is_active: true, is_addon: false, sort_order: 0 })
}
// today1: ?bizpaused=1, the owner has paused bookings. ?fullday=1, today taken from 09:00 to 19:00,
// half-hour visits back to back, so the cover says full and finds the next free time.
if (quiet('bizpaused')) DATA.businesses[0].is_active = false
// fix1: ?walkin=1, today's 10:00 booking was added by the business, with no account and no email.
if (quiet('walkin')) Object.assign(DATA.appointments[0], { source: 'manual', client_id: null, client_email: '' })
// ?emptyday=1: today's two bookings move two days on, so today is open and empty but the business is not new.
if (quiet('emptyday')) DATA.appointments.forEach((a) => { if (a.appointment_date === key) a.appointment_date = dk(2) })
if (quiet('fullday')) DATA.appointments = [...DATA.appointments.filter((a) => a.appointment_date !== key), ...Array.from({ length: 20 }, (_, i) => {
  const m = 9 * 60 + i * 30
  return { id: `f${i}`, business_id: 'b1', staff_id: 'm1', service_id: 's1', appointment_date: key, appointment_time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00`, duration_minutes: 30, status: 'confirmed', source: 'online', client_name: i % 2 ? 'Oluwaseun Adebayo-Okonkwo' : 'Ana Ferreira', client_phone: '', client_email: '', notes: '', services: { service_name: 'Haircut', price: 18 } }
})]
// ?opentoday=1: open today as well (the test business is closed on Sundays).
if (quiet('opentoday')) {
  const dow = new Date(`${key}T12:00:00Z`).getUTCDay()
  if (!DATA.availability.some((a) => a.day_of_week === dow)) DATA.availability.push({ id: `a${dow}`, business_id: 'b1', staff_id: null, day_of_week: dow, start_time: '09:00:00', end_time: '19:00:00' })
}
DATA.client_errors = [
  { id: 'e1', message: "TypeError: Cannot read properties of undefined (reading 'map')", stack: "TypeError: Cannot read properties of undefined (reading 'map')\n    at Agenda (Agenda.jsx:40:12)", app: 'app', path: '/portal/calendar', release: 'index-B7x', user_agent: 'Mozilla/5.0 (iPhone)', user_id: 'u1', count: 14, first_seen_at: '2026-09-28T10:00:00Z', last_seen_at: new Date().toISOString() },
  { id: 'e2', message: 'ReferenceError: slot is not defined', stack: 'ReferenceError: slot is not defined\n    at TimeGrid (TimeGrid.jsx:9:3)', app: 'app', path: '/femtos-barbearia', release: 'index-B7x', user_agent: 'Mozilla/5.0 (Android)', user_id: null, count: 2, first_seen_at: '2026-09-29T10:00:00Z', last_seen_at: '2026-09-29T11:00:00Z' },
]
if (quiet('extras')) { DATA.services[0].is_addon = false; DATA.services[1].is_addon = true; DATA.appointments[0].addons = [{ id: 's2', name: 'Beard trim', minutes: 20, price: 12 }] }
if (quiet('blocks')) DATA.time_blocks.push({ id: 'tb1', business_id: 'b1', staff_id: null, starts_at: `${key}T17:00:00`, ends_at: `${key}T18:00:00`, reason: 'Doctor' }, { id: 'tb2', business_id: 'b1', staff_id: null, starts_at: `${dk(9)}T00:00:00`, ends_at: `${dk(11)}T00:00:00`, reason: 'Holiday' })
const REVIEWS = [
  { id: 'rv1', appointment_id: 'p9', rating: 5, body: 'Best fade I have had in Lisbon. On time, and Miles remembered how I like it.', client_name: 'Ana Ferreira', author: 'Ana F.', service: 'Haircut', staff_name: 'Miles Farra', date: dk(-2), time: '10:00', created_at: `${dk(-1)}T09:00:00Z`, reply: null, replied_at: null, hidden: false, reported: false, visit_month: 'September 2026' },
  { id: 'rv2', appointment_id: 'p8', rating: 4, body: null, client_name: 'Jameson Clarke', author: 'Jameson C.', service: 'Beard trim', staff_name: null, date: dk(-9), time: '15:00', created_at: `${dk(-8)}T09:00:00Z`, reply: 'Thanks Jameson, see you next time.', replied_at: `${dk(-7)}T09:00:00Z`, hidden: false, reported: false, visit_month: 'September 2026' },
  { id: 'rv3', appointment_id: 'p7', rating: 1, body: 'Never went there but it looks bad.', client_name: 'Rui Costa', author: 'Rui C.', service: 'Haircut', staff_name: null, date: dk(-12), time: '12:00', created_at: `${dk(-11)}T09:00:00Z`, reply: null, replied_at: null, hidden: false, reported: true, visit_month: 'September 2026' },
]
const summary = (items) => ({ count: items.length, average: items.length ? Math.round((items.reduce((s, r) => s + r.rating, 0) / items.length) * 10) / 10 : null, stars: [5, 4, 3, 2, 1].map((n) => items.filter((r) => r.rating === n).length) })
const LADDER = [['joined', 0, 10, 'Joins LocAppoint'], ['bookings_1', 1, 20, 'First booking'], ['bookings_10', 10, 30, '10 bookings'], ['bookings_25', 25, 50, '25 bookings'], ['bookings_50', 50, 75, '50 bookings'], ['bookings_100', 100, 100, '100 bookings']].map(([milestone, bookings, points, label]) => ({ milestone, bookings, points, label }))
const INVITED = [
  { business_name: 'Corte Fino', city: 'Lisbon', joined_at: `${dk(-40)}T10:00:00Z`, live: true, bookings: 12, points: 60, reached: ['joined', 'bookings_1', 'bookings_10'] },
  { business_name: 'Studio Unhas Porto', city: 'Porto', joined_at: `${dk(-3)}T10:00:00Z`, live: false, bookings: 0, points: 10, reached: ['joined'] },
]
const CLIENTS = [
  { key: 'p:912345678', name: 'Ana Silva', phone: '+351 912 345 678', email: 'ana@example.pt', visits: 5, no_shows: 1, late_cancels: 0, reliability: 83, spent: 90, first_visit: dk(-150), last_visit: dk(-32), next_at: null, gap_days: 29, due_on: dk(-3), recent: ['came', 'came', 'no_show', 'came', 'came', 'came'], service_id: 's1', staff_id: 'm1', has_note: true },
  { key: 'p:933000111', name: 'Rui Costa', phone: '933000111', email: null, visits: 8, no_shows: 0, late_cancels: 0, reliability: 100, spent: 144, first_visit: dk(-120), last_visit: dk(-10), next_at: `${dk(4)}T11:00:00`, gap_days: 16, due_on: null, recent: Array(8).fill('came'), service_id: 's1', staff_id: 'm1', has_note: false },
  { key: 'e:joao@example.pt', name: 'Joao Pereira', phone: null, email: 'joao@example.pt', visits: 1, no_shows: 2, late_cancels: 1, reliability: 25, spent: 12, first_visit: dk(-60), last_visit: dk(-60), next_at: null, gap_days: null, due_on: null, recent: ['late_cancel', 'no_show', 'no_show', 'came'], service_id: 's2', staff_id: 'm1', has_note: false },
  { key: 'p:966555444', name: 'Marta Nunes', phone: '966555444', email: null, visits: 0, no_shows: 0, late_cancels: 0, reliability: null, spent: 0, first_visit: null, last_visit: null, next_at: `${dk(1)}T09:30:00`, gap_days: null, due_on: null, recent: [], service_id: 's2', staff_id: 'm1', has_note: false },
]
const NOTES = { 'p:912345678': 'Likes a skin fade, number 2 on top.' }
const clientRpc2 = {
  business_clients: () => (quiet('noclients') ? [] : CLIENTS.map((c) => ({ ...c, has_note: Boolean(NOTES[c.key]) }))),
  client_history: (args) => ({
    note: NOTES[args.p_key] ? { body: NOTES[args.p_key], updated_at: `${dk(-5)}T10:00:00Z` } : null,
    visits: [
      { id: 'h1', date: dk(-32), time: '10:00', service: 'Haircut', staff: 'Miles Farra', price: 18, status: 'confirmed', outcome: 'came', source: 'web' },
      { id: 'h2', date: dk(-61), time: '10:30', service: 'Haircut', staff: 'Miles Farra', price: 18, status: 'no_show', outcome: 'no_show', source: 'web' },
      { id: 'h3', date: dk(-90), time: '11:00', service: null, staff: null, price: 18, status: 'completed', outcome: 'came', source: 'manual' },
    ],
  }),
  save_client_note: (args) => { if (args.p_body.trim()) NOTES[args.p_key] = args.p_body.trim(); else delete NOTES[args.p_key]; return null },
}
const TEAM = [
  { id: 'm1', display_name: 'Miles Farra', role: 'owner', is_bookable: true, sort_order: 0, login_email: 'milesfarra@gmail.com', invite_token: null, services: [], upcoming: 4, served_30: 31 },
  { id: 'm2', display_name: 'Ana Costa', role: 'staff', is_bookable: true, sort_order: 1, login_email: null, invite_token: null, services: ['s1'], upcoming: 2, served_30: 12 },
  { id: 'm3', display_name: 'Rui Lopes', role: 'staff', is_bookable: false, sort_order: 2, login_email: 'rui@example.pt', invite_token: null, services: [], upcoming: 0, served_30: 0 },
]
// nav1: ?team=1 makes Ana Costa a working member too, so Today and Calendar show the team filter.
if (quiet('team')) DATA.business_members.push({ id: 'm2', user_id: 'u2', business_id: 'b1', role: 'staff', display_name: 'Ana Costa', status: 'active', is_bookable: true, sort_order: 1 })
const TOKEN = 'a'.repeat(40)
const teamRpc = {
  team_members: () => (quiet('solo') ? TEAM.slice(0, 1) : TEAM),
  add_team_member: (args) => { const id = `m${TEAM.length + 1}`; TEAM.push({ id, display_name: args.p_name.trim(), role: 'staff', is_bookable: true, sort_order: TEAM.length, login_email: null, invite_token: null, services: [], upcoming: 0, served_30: 0 }); return id },
  update_team_member: (args) => { Object.assign(TEAM.find((m) => m.id === args.p_member_id), { display_name: args.p_name.trim(), is_bookable: args.p_bookable }); return null },
  set_member_services: (args) => { TEAM.find((m) => m.id === args.p_member_id).services = args.p_service_ids; return null },
  member_invite_link: (args) => { TEAM.find((m) => m.id === args.p_member_id).invite_token = TOKEN; return TOKEN },
  remove_team_member: (args) => {
    const m = TEAM.find((x) => x.id === args.p_member_id)
    if (m.upcoming) throw new Error(`${m.display_name} has ${m.upcoming} bookings ahead. Move them to someone else first.`)
    TEAM.splice(TEAM.indexOf(m), 1)
    return null
  },
  team_invite_info: (args) => (args.p_token === TOKEN ? { display_name: 'Ana Costa', business_name: 'Femtos Barbearia', city: 'Lisbon', logo_url: null, owner_name: 'Miles Farra' } : null),
  accept_team_invite: () => 'b1',
}
const referralRpc = {
  my_referrals: () => ({ code: 'ab12cd34', points: quiet('noinvites') ? 0 : 70, ladder: LADDER, invited: quiet('noinvites') ? [] : INVITED }),
  claim_referral: () => false,
}
const reviewRpc = {
  owner_reviews: () => (quiet('noreviews') ? { ...summary([]), waiting: 0, items: [] } : { ...summary(REVIEWS), waiting: REVIEWS.filter((r) => !r.reply).length, items: REVIEWS }),
  public_reviews: (args) => (quiet('noreviews') ? { ...summary([]), items: [] } : { ...summary(REVIEWS), count: 7, items: REVIEWS.slice(0, 2).map(({ client_name, ...r }) => ({ ...r, id: `${r.id}-${args.p_offset || 0}` })) }),
  business_ratings: () => (quiet('noreviews') ? [] : [{ business_id: 'b1', average: 4.7, count: 12 }]),
  review_by_link: () => (quiet('reviewed') ? { can_review: false, can_edit: true, review: { id: 'x', rating: 4, body: 'Good.', reply: null, created_at: new Date().toISOString() } } : { can_review: true, can_edit: false, review: null }),
  submit_review_by_link: (args) => ({ can_review: false, can_edit: true, review: { id: 'new', rating: args.p_rating, body: args.p_body, reply: null, created_at: new Date().toISOString() } }),
  submit_my_review: (args) => ({ can_review: false, can_edit: true, review: { id: 'new', rating: args.p_rating, body: args.p_body, reply: null, created_at: new Date().toISOString() } }),
  reply_to_review: () => null,
  report_review: () => null,
}

const clientRpc = {
  my_rebook: () => rebookPlaces(),
  // ?travel=1 with an area known (a visit at the client's place): the earliest time the client could have
  // picked goes, so the travel does not fit. Today that is the next hour in Lisbon, at any time of day.
  get_available_slots: (args) => (args.p_zone && quiet('travel') ? withoutFirstPickable(slots(args.p_staff_id), args.p_date) : slots(args.p_staff_id)),
  booking_by_link: () => guestBooking(),
  cancel_by_link: () => { Object.assign(GUEST_CHANGES, { status: 'cancelled', cancelled_by: 'client' }); return null },
  rebook_by_link: () => ({ business: femtos(), booking: { service: { ...haircut, active: true }, staff_id: 'm2', staff_name: 'Rita', staff_count: 2, addon_ids: new URLSearchParams(window.location.search).get('extras') === '1' ? ['s2'] : null }, rhythm: rhythm(), client: { name: 'Ana Guest', email: 'ana@guest.pt', phone: '+351911111111' }, emails_stopped: false }),
  stop_emails_by_link: () => true,
  book_appointment: () => 'new-booking',
}

// Admin views (admin.sql). ?adminempty=1 shows a brand-new platform.
const adminEmpty = () => new URLSearchParams(window.location.search).get('adminempty') === '1'
const adminDays = () => Array.from({ length: 30 }, (_, i) => ({ day: new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10), bookings: i % 5, signups: i % 3 }))
const ADMIN_BIZ = [
  { id: 'b1', name: 'Femtos Barbearia', slug: 'femtos-barbearia', category: 'barbershop', category_detail: null, city: 'Lisbon', country: 'PT', is_active: true, is_demo: true, created_at: '2026-08-01T10:00:00Z', launched_at: '2026-08-02T10:00:00Z', owner_name: 'Miles Farra', owner_email: 'milesfarra@gmail.com', owner_phone: '+351 912 345 678', has_logo: true, has_description: true, services: 6, has_hours: true, team: 2, bookings: 40, bookings_30d: 12, upcoming: 3, last_booking_at: '2026-09-30T10:00:00Z', rating: 4.8, reviews: 12, owner_last_seen: '2026-09-30T10:00:00Z' },
  { id: 'b2', name: 'Nove Nails', slug: 'nove-nails', category: 'nails', category_detail: null, city: 'Porto', country: 'PT', is_active: true, is_demo: false, created_at: '2026-09-28T10:00:00Z', launched_at: null, owner_name: 'Ines Costa', owner_email: 'ines@nove.pt', owner_phone: null, has_logo: false, has_description: false, services: 2, has_hours: true, team: 1, bookings: 0, bookings_30d: 0, upcoming: 0, last_booking_at: null, rating: null, reviews: 0, owner_last_seen: null },
  { id: 'b3', name: 'Lekki Cuts', slug: 'lekki-cuts', category: 'barbershop', category_detail: null, city: 'Lagos', country: 'NG', is_active: true, is_demo: false, created_at: '2026-09-10T10:00:00Z', launched_at: '2026-09-12T10:00:00Z', owner_name: 'Tunde Bello', owner_email: 'tunde@lekki.ng', owner_phone: '+234 800 000 0000', has_logo: true, has_description: true, services: 4, has_hours: true, team: 3, bookings: 9, bookings_30d: 9, upcoming: 2, last_booking_at: '2026-09-29T10:00:00Z', rating: null, reviews: 0, owner_last_seen: '2026-09-29T10:00:00Z' },
]
const ADMIN_BOOKINGS = Array.from({ length: 63 }, (_, i) => ({
  id: `ab${i}`, business: i % 2 ? 'Lekki Cuts' : 'Femtos Barbearia', slug: 'x', is_demo: i % 2 === 0, service: 'Haircut',
  client_name: i === 0 ? 'Ana Ferreira' : `Client ${i}`, client_email: i === 0 ? 'ana@mail.pt' : `c${i}@mail.com`, has_account: i % 3 === 0,
  date: '2026-10-02', time: '10:30', status: ['confirmed', 'pending', 'completed', 'no_show', 'cancelled'][i % 5], source: i % 4 ? 'web' : 'manual',
  price: i % 2 ? 15000 : 18, currency: i % 2 ? 'NGN' : 'EUR', cancelled_by: i % 5 === 4 ? 'client' : null, created_at: '2026-09-30T10:00:00Z',
}))
const ADMIN_PEOPLE = [
  { id: 'u1', name: 'Miles Farra', email: 'milesfarra@gmail.com', type: 'business', is_admin: true, joined_at: '2026-03-14T10:00:00Z', last_sign_in_at: '2026-09-30T10:00:00Z', providers: ['email', 'google'], business: 'Femtos Barbearia', bookings: 0, app: { platform: 'android', version: '1.0.7', seen_at: '2026-09-30T10:00:00Z' }, push_phones: 1 },
  { id: 'u2', name: 'Ana Ferreira', email: 'ana@mail.pt', type: 'client', is_admin: false, joined_at: '2026-09-20T10:00:00Z', last_sign_in_at: null, providers: ['email'], business: null, bookings: 3, app: null, push_phones: 0 },
]
const page = (rows, a) => {
  const q = (a.p_search || '').toLowerCase()
  const hit = rows.filter((r) => (!q || JSON.stringify(r).toLowerCase().includes(q)) && (!a.p_status || r.status === a.p_status) && (!a.p_type || r.type === a.p_type))
  return { total: hit.length, rows: hit.slice(a.p_offset || 0, (a.p_offset || 0) + (a.p_limit || 50)) }
}
// adminfix5: People as a list with a panel.
const PEOPLE_LIST = () => ADMIN_PEOPLE.map((p) => ({ ...p, last_in: p.last_sign_in_at, phone: p.id === 'u1' ? '+351 912 345 678' : null, business: p.business ? { id: 'b1', name: p.business } : null }))
const PERSON = (id) => {
  const p = PEOPLE_LIST().find((x) => x.id === id) || PEOPLE_LIST()[0]
  return { ...p, push_enabled: true, sign_in: { last_in: p.last_in, confirmed: p.id === 'u1', providers: p.providers },
    businesses: p.business ? [{ id: 'b1', name: p.business.name, slug: 'femtos-barbearia', stage: 'live' }] : [],
    bookings: p.id === 'u2' ? { all: 3, coming: 1, completed: 1, no_shows: 1, cancelled: 0, places: 2 } : { all: 0, coming: 0, completed: 0, no_shows: 0, cancelled: 0, places: 0 },
    recent: p.id === 'u2' ? [{ id: 'a1', business: 'Femtos Barbearia', service: 'Haircut', date: '2026-10-04', time: '15:00', status: 'completed' }, { id: 'a2', business: 'Nove Unhas', service: 'Gel nails', date: '2026-09-20', time: '11:00', status: 'no_show' }] : [],
    trust: { blocked_by: p.id === 'u2' ? 1 : 0, tickets: 0, reviews: 1 } }
}
export const adminRpc = {
  admin_people_list: (a) => {
    const all = adminEmpty() ? [] : PEOPLE_LIST()
    const q = (a.p_search || '').toLowerCase()
    const hit = all.filter((r) => (!q || JSON.stringify(r).toLowerCase().includes(q)) && (!a.p_type || (a.p_type === 'app' ? r.app : a.p_type === 'admin' ? r.is_admin : r.type === a.p_type)))
    return { total: hit.length, counts: { all: all.length, business: all.filter((r) => r.type === 'business').length, client: all.filter((r) => r.type === 'client').length, app: all.filter((r) => r.app).length, admin: all.filter((r) => r.is_admin).length, new_30d: 2, new_prev: 1 },
      rows: hit.slice(a.p_offset || 0, (a.p_offset || 0) + (a.p_limit || 50)) }
  },
  admin_person: (a) => PERSON(a.p_id),
  admin_overview: () => (adminEmpty() ? {
    businesses: { live: 0, setup: 0, paused: 0, new_7d: 0, by_city: [] },
    bookings: { today: 0, next_7d: 0, waiting: 0, made_7d: 0, made_30d: 0, completed_30d: 0, no_show_30d: 0, cancelled_30d: 0, value_30d: {}, by_source_30d: [] },
    people: { owners: 0, clients: 0, new_7d: 0, new_30d: 0, deleted_30d: 0 },
    apps: { people_30d: [], phones_with_push: {} }, messages_7d: {}, errors_7d: { distinct: 0, times: 0 }, waitlist: 0, daily: adminDays().map((d) => ({ ...d, bookings: 0, signups: 0 })),
  } : {
    businesses: { live: 1, setup: 1, paused: 0, new_7d: 1, by_city: [{ city: 'Lisbon', count: 1 }, { city: 'Porto', count: 1 }, { city: 'Lagos', count: 1 }] },
    bookings: { today: 4, next_7d: 11, waiting: 2, made_7d: 9, made_30d: 31, completed_30d: 18, no_show_30d: 2, cancelled_30d: 3, value_30d: { EUR: 540, NGN: 135000 }, by_source_30d: [{ source: 'web', count: 26 }, { source: 'manual', count: 5 }] },
    people: { owners: 3, clients: 21, new_7d: 4, new_30d: 12, deleted_30d: 1 },
    apps: { people_30d: [{ platform: 'android', version: '1.0.7', people: 5 }, { platform: 'android', version: '1.0.2', people: 1 }], phones_with_push: { android: 4 } },
    messages_7d: { email: { sent: 40, failed: 1 }, push: { sent: 12, skipped: 3 } },
    errors_7d: { distinct: 2, times: 16 }, waitlist: 214, daily: adminDays(),
  }),
  admin_businesses: () => (adminEmpty() ? [] : ADMIN_BIZ),
  admin_bookings: (a) => page(adminEmpty() ? [] : ADMIN_BOOKINGS, a),
  admin_people: (a) => page(adminEmpty() ? [] : ADMIN_PEOPLE, a),
}

export const calls = []
window.__calls = calls

let seq = 0

const builder = (table) => {
  let rows = [...(DATA[table] || [])]
  let mode = 'many'
  let op = 'select'
  let change = null
  let inserted = null
  // craft1: order() sorts like the database does, so screens that reverse or group see real order.
  const orders = []
  const api = {
    select(cols) { if (table === 'appointments' && /cancel_cutoff_minutes/.test(cols || '')) rows = new URLSearchParams(window.location.search).get('nobookings') === '1' ? [] : [...DATA.my_appointments]; return api },
    eq(k, v) { rows = rows.filter((r) => !(k in r) || r[k] === v); return api },
    in(k, vals) { rows = rows.filter((r) => vals.includes(r[k])); return api },
    neq() { return api }, gte() { return api }, lte() { return api }, lt() { return api },
    // ring1: the rings table filters like the database, so a ring that ended or ran out never loads.
    gt(k, v) { if (table === 'call_rings') rows = rows.filter((r) => r[k] > v); return api },
    is(k, v) { if (table === 'call_rings' && v === null) rows = rows.filter((r) => r[k] === null || r[k] === undefined); return api }, not() { return api }, or() { return api }, order(k, o) { orders.push([k, o?.ascending !== false]); return api }, limit() { return api }, range() { return api },
    ilike() { return api }, contains() { return api }, filter() { return api }, match() { return api },
    insert(v) { op = 'insert'; inserted = (Array.isArray(v) ? v : [v]).map((r) => ({ id: `${table}-${++seq}`, ...r })); calls.push(['insert', table, v]); return api },
    update(v) { op = 'update'; calls.push(['update', table, v]); change = v; return api },
    upsert(v) { calls.push(['upsert', table, v]); return api },
    delete() { op = 'delete'; calls.push(['delete', table]); return api },
    single() { mode = 'single'; return api }, maybeSingle() { mode = 'maybe'; return api },
    then(resolve, reject) {
      calls.push(['from', table])
      if (window.__failNext && op !== 'select') { window.__failNext = false; return Promise.resolve({ data: null, error: { code: window.__failCode || '500', message: window.__failMessage || 'fail' } }).then(resolve, reject) }
      if (op === 'insert') {
        DATA[table] = [...(DATA[table] || []), ...inserted]
        rows = inserted
      }
      if (op === 'update') rows.forEach((r) => Object.assign(r, change))
      if (op === 'delete') {
        const gone = new Set(rows.map((r) => r.id))
        calls.push(['deleted', table, [...gone]])
        DATA[table] = DATA[table].filter((r) => !gone.has(r.id))
      }
      const out = rows.map((r) => ({ ...r }))
      if (op === 'select' && orders.length) {
        out.sort((x, y) => {
          for (const [k, up] of orders) {
            const a = x[k], b = y[k]
            if (a === b || a === undefined || b === undefined) continue
            return (a < b ? -1 : 1) * (up ? 1 : -1)
          }
          return 0
        })
      }
      const data = mode === 'many' ? out : out[0] || null
      return Promise.resolve({ data, error: null, count: out.length }).then(resolve, reject)
    },
  }
  return api
}

// Payouts server function: ?payoutstate=not_started|pending|waiting|restricted|active|error|paystack|paystack-active
const PAYOUT_ROWS = {
  not_started: { provider: 'stripe', status: 'not_started', details_due: [] },
  pending: { provider: 'stripe', status: 'pending', details_due: ['identity.individual.date_of_birth.day', 'identity.individual.date_of_birth.month', 'identity.individual.address.city', 'identity.individual.phone'] },
  waiting: { provider: 'stripe', status: 'pending', details_due: [] },
  restricted: { provider: 'stripe', status: 'restricted', details_due: ['external_account'] },
  active: { provider: 'stripe', status: 'active', bank_name: 'Millennium BCP', account_last4: '6789', details_due: [] },
  'active-nobank': { provider: 'stripe', status: 'active', details_due: [] },
  paystack: { provider: 'paystack', status: 'not_started', details_due: [] },
  'paystack-active': { provider: 'paystack', status: 'active', bank_name: 'Access Bank', account_last4: '6789', details_due: [] },
}
// Money on the Payments page: ?money=full (Stripe, paid bookings and payouts), ?money=error; empty by default.
const MONEY_EMPTY = { provider: 'stripe', currency: 'EUR', net_exact: true, on_way: { total: 0, days: [] }, month: { paid_out: 0, earned: 0, bookings: 0, refunded: 0 }, payouts: [], payments: [] }
const money = () => {
  const mode = new URLSearchParams(window.location.search).get('money')
  if (mode === 'error') return failed('Stripe test mode: the balance could not load')
  if (mode !== 'full') return { data: MONEY_EMPTY, error: null }
  return { data: {
    ...MONEY_EMPTY,
    on_way: { total: 34.62, days: [{ date: dk(1), amount: 11.38, exact: true }, { date: dk(3), amount: 23.24, exact: false }] },
    month: { paid_out: 46.1, earned: 80.48, bookings: 7, refunded: 6 },
    payouts: [{ id: 'po_2', amount: 11.38, date: dk(1), status: 'on_way' }, { id: 'po_1', amount: 46.1, date: dk(-2), status: 'paid' }],
    payments: [
      { id: 'pay_2', appointment_id: 'p1', paid_at: new Date().toISOString(), client: 'Joseey John', service: 'Barba com toalha quente', date: dk(3), time: '11:00', paid: 12.49, net: 11.38, refunded: 0 },
      { id: 'pay_1', appointment_id: 'p2', paid_at: new Date().toISOString(), client: 'Ana Guest', service: 'Haircut', date: dk(-3), time: '10:00', paid: 18.49, net: null, refunded: 18.49 },
    ],
  }, error: null }
}
const failed = (message) => ({ data: null, error: { context: { json: async () => ({ error: message }) } } })
const payouts = (body) => {
  const state = new URLSearchParams(window.location.search).get('payoutstate') || 'not_started'
  if (state === 'error') return failed('Payouts are not switched on yet')
  const row = { test: true, ...(PAYOUT_ROWS[state] || PAYOUT_ROWS.not_started) }
  if (body.action === 'status') return { data: row, error: null }
  if (body.action === 'start' || body.action === 'manage') return { data: { url: `/?path=${encodeURIComponent('/portal/payments')}&payouts=return&payoutstate=active` }, error: null }
  if (body.action === 'money') return money()
  if (body.action === 'banks') return { data: { banks: [{ code: '044', name: 'Access Bank' }, { code: '058', name: 'GTBank' }] }, error: null }
  if (body.action === 'resolve') {
    if (body.account_number === '0123456789') return { data: { account_name: 'ADEBAYO OLUWASEUN', matches: true, owner_name: 'Adebayo Oluwaseun', business_name: 'Femtos Barbearia' }, error: null }
    if (body.account_number === '0987654321') return { data: { account_name: 'CHIDI EZE', matches: false, owner_name: 'Adebayo Oluwaseun', business_name: 'Femtos Barbearia' }, error: null }
    return failed('We could not find that account. Check the number and the bank.')
  }
  if (body.action === 'review') return { data: { number: 1052, again: false }, error: null }
  if (body.action === 'connect') return { data: { ...PAYOUT_ROWS['paystack-active'], test: true, account_name: 'ADEBAYO OLUWASEUN' }, error: null }
  return failed('Unknown action')
}

// Pay at booking: ?payquote=online|lagos|error turns online payment on; ?paystate=paid|pending|waiting|released|refunding.
const payParam = (k) => new URLSearchParams(window.location.search).get(k)
const PAY_POLICY = { free_hours: 24, keep_pct: 50, no_show_keep_pct: 50 }
const PAY_REF = `cs_test_${'a'.repeat(24)}`
// Receipts: /r/<token> with ?receipt=refund|missing; payment by default.
const RECEIPT = {
  kind: 'payment', number: 'FEM-00012', client_name: 'Joseey John',
  business: { name: 'Femtos Barbearia', address: 'Rua de Cedofeita 120', city: 'Porto', country: 'PT' },
  booking: { service: 'Barba com toalha quente', staff: 'Miles Farra', date: '2026-10-06', time: '11:00' },
  lines: [{ label: 'Barba com toalha quente', amount: 12 }, { label: 'LocAppoint service fee', amount: 0.49 }],
  total: 12.49, currency: 'EUR', method: 'card', refund_of: null, issued_at: '2026-10-03T10:00:00Z', manage_token: 'tok-1234567890abcdef1234567890abcdef',
}
const receiptRpc = (name) => {
  const mode = payParam('receipt')
  if (name === 'receipt_by_token') {
    if (mode === 'missing') return { data: null, error: null }
    if (mode === 'refund') return { data: { ...RECEIPT, kind: 'refund', number: 'FEM-00013', refund_of: 'FEM-00012', lines: [{ label: 'Cancelled after free cancellation closed', amount: 6 }], total: 6 }, error: null }
    return { data: RECEIPT, error: null }
  }
  if (name === 'receipts_by_link') return { data: payParam('guestpaid') ? [{ kind: 'payment', number: 'FEM-00020', token: 's'.repeat(32), total: 18.49, currency: 'EUR' }] : [], error: null }
  return null
}

const payRpc = (name, args) => {
  const receipt = receiptRpc(name)
  if (receipt) return receipt
  if (name === 'booking_money') {
    const policy = { ...PAY_POLICY }
    return { data: (args?.p_ids || []).map((id) => ({ id, refund: PAID_REFUNDS[id] ?? null, policy })), error: null }
  }
  const mode = payParam('payquote')
  if (name === 'payment_quote') {
    if (mode === 'error') return { data: null, error: { message: 'down' } }
    if (mode === 'lagos') return { data: { online: true, provider: 'paystack', currency: 'NGN', price: 15000, client_fee: 225, total: 15225, methods: ['transfer', 'card'], hold_minutes: 35, policy: PAY_POLICY }, error: null }
    if (mode === 'online') return { data: { online: true, provider: 'stripe', currency: 'EUR', price: 25, client_fee: 0.5, total: 25.5, methods: ['card'], hold_minutes: 35, policy: PAY_POLICY }, error: null }
    return { data: { online: false }, error: null }
  }
  if (name === 'book_appointment' && mode && mode !== 'error') return { data: '00000000-0000-4000-8000-0000000000aa', error: null }
  if (name === 'payment_state') {
    const s = payParam('paystate') || 'paid'
    const paid = s === 'paid' || s === 'pending'
    return { data: { state: paid ? 'paid' : s, status: s === 'pending' ? 'pending' : 'confirmed', business_name: 'Femtos Barbearia', slug: 'femtos-barbearia', address: 'Rua de Cedofeita 120', city: 'Porto', auto_confirm: s !== 'pending', service_name: 'Haircut', date: '2026-10-09', time: '10:00', duration_minutes: 30, price: 25, client_fee: 0.5, amount: 25.5, currency: 'EUR', provider: 'stripe', email: paid ? 'ana@guest.pt' : null, manage_token: paid ? 'tok-1234567890abcdef1234567890abcdef' : null }, error: null }
  }
  if (name === 'payment_abandon') return { data: 'released', error: null }
  return null
}
// Address search (?places=1 switches it on): two suggestions, one in Matosinhos (an area, 7.5 km),
// one in Santo Tirso (24 km, not an area).
const PLACES = {
  'ChIJnear00000001': { id: 'ChIJnear00000001', address: 'Rua Brito Capelo 200, 4450-073 Matosinhos', lat: 41.1821, lng: -8.6891, zone: 'Matosinhos', km: 7.5 },
  'ChIJfar000000001': { id: 'ChIJfar000000001', address: 'Rua de Camilo 10, 4780-373 Santo Tirso', lat: 41.3431, lng: -8.4775, zone: null, km: 24.2 },
}
const placesFn = (body) => {
  if (!quiet('places')) return { data: { on: false }, error: null }
  if (body.action === 'ping') return { data: { on: true }, error: null }
  // geo3: a place named in a search, as a point.
  if (body.action === 'where') return { data: { on: true, spot: /abeokuta/i.test(body.input || '') ? { lat: 7.15, lng: 3.35, label: 'Abeokuta' } : null }, error: null }
  if (body.action === 'suggest') return { data: { on: true, items: [{ id: 'ChIJnear00000001', main: 'Rua Brito Capelo 200', rest: '4450-073 Matosinhos' }, { id: 'ChIJfar000000001', main: 'Rua de Camilo 10', rest: '4780-373 Santo Tirso' }] }, error: null }
  const b = DATA.businesses[0]
  const p = PLACES[body.place_id]
  if (body.action === 'place' && p) {
    const radius = b.lat != null ? Number(b.service_radius_km) || null : null
    // geo5: ?road=1 adds the drive by road from the shop, as a quote with its fee.
    const travel = quiet('road') ? { quote_id: '00000000-0000-4000-8000-0000000000q1', km: 9.4, minutes: 25, fee: 7.5 } : null
    return { data: { on: true, place: { ...p, km: radius ? p.km : null, in_zone: Boolean(p.zone && (b.service_zones || []).includes(p.zone)), in_reach: Boolean(radius && p.km <= radius), travel } }, error: null }
  }
  if (body.action === 'shop' && p) return { data: { on: true, shop: { address: p.address, lat: p.lat, lng: p.lng } }, error: null }
  return { data: { error: 'Unknown action' }, error: null }
}
// The AI step (R1b): a long sentence about a son becomes a kids' cut after 13:00; anything with "zzz" is
// not understood; "?ai=off" is the AI over its cap.
const understandFn = ({ text = '' }) => {
  if (new URLSearchParams(window.location.search).get('ai') === 'off') return { data: { on: false, reason: 'budget' }, error: null }
  if (/son/.test(text)) return { data: { on: true, fields: { understood: true, what: 'kids', kids: true, time: 'r:13:00-23:59' } }, error: null }
  if (/zzz/.test(text)) return { data: { on: true, fields: { understood: false } }, error: null }
  if (/trim my hair/.test(text)) return { data: { on: true, fields: { understood: true, what: 'haircut' } }, error: null }
  return { data: { on: true, fields: { understood: false } }, error: null }
}

// Demand (doc 35): searches from Nigeria, Portugal and Kenya, two misses, one "Tell me when".
// admin1: the Overview. ?adminempty=1 is a new platform; the country filter keeps Lagos or Portugal only.
// adminfix2: app errors grouped, with a resolved one; resolving moves a group between the views.
const ERR_GROUPS = [
  { key: 'g1', message: "TypeError: Cannot read properties of undefined (reading 'map')", stack: "TypeError: Cannot read properties of undefined (reading 'map')\n    at Agenda (https://locappoint.com/assets/Agenda-B7x.js:40:12)\n    at renderWithHooks (https://locappoint.com/assets/vendor-react-9f2.js:1:22011)\n    at updateFunctionComponent (https://locappoint.com/assets/vendor-react-9f2.js:1:44120)\n    at Calendar (https://locappoint.com/assets/Calendar-C1q.js:88:3)", path: '/portal/calendar', paths: ['/portal/calendar', '/portal'], app: 'app', release: 'index-B7x', releases: ['index-A2c', 'index-B7x'], user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', user_agents: ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Linux; Android 14; SM-A546B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36'], times: 14, people: 5, signed_in: true, first_seen: '2026-09-28T10:00:00Z', last_seen: new Date(Date.now() - 20 * 60000).toISOString(), resolved: false, resolved_at: null, came_back_at: new Date(Date.now() - 2 * 86400000).toISOString(), days: [0, 0, 1, 0, 2, 0, 0, 1, 0, 3, 2, 1, 0, 4] },
  { key: 'g2', message: 'ReferenceError: slot is not defined', stack: 'ReferenceError: slot is not defined\n    at TimeGrid (https://locappoint.com/assets/TimeGrid-D4k.js:9:3)', path: '/femtos-barbearia', paths: ['/femtos-barbearia'], app: 'app', release: 'index-B7x', releases: ['index-B7x'], user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', user_agents: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'], times: 2, people: 1, signed_in: false, first_seen: '2026-09-29T10:00:00Z', last_seen: new Date(Date.now() - 3 * 86400000).toISOString(), resolved: false, resolved_at: null, came_back_at: null, days: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0] },
  { key: 'g3', message: 'Failed to fetch dynamically imported module: /assets/Calendar-old.js', stack: 'TypeError: Failed to fetch dynamically imported module: /assets/Calendar-old.js', path: '/portal/calendar', paths: ['/portal/calendar'], app: 'app', release: 'index-A2c', releases: ['index-A2c'], user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', user_agents: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15'], times: 6, people: 3, signed_in: true, first_seen: '2026-10-02T10:00:00Z', last_seen: '2026-10-05T10:00:00Z', resolved: true, resolved_at: '2026-10-06T09:00:00Z', came_back_at: null, days: Array(14).fill(0) },
]
adminRpc.admin_errors = ({ p_view = 'open' }) => ({
  counts: { open: ERR_GROUPS.filter((g) => !g.resolved).length, resolved: ERR_GROUPS.filter((g) => g.resolved).length },
  rows: ERR_GROUPS.filter((g) => g.resolved === (p_view === 'resolved')).map((g) => ({ ...g })),
})
adminRpc.admin_error_resolve = ({ p_key, p_resolved }) => {
  const g = ERR_GROUPS.find((x) => x.key === p_key)
  if (g) Object.assign(g, { resolved: p_resolved !== false, resolved_at: p_resolved !== false ? new Date().toISOString() : null })
  return null
}
// adminfix2: the WhatsApp agent's inbox, one conversation for each outcome.
const WA_INBOX = [
  { phone: '351911222333', profile_name: 'Ana', linked_name: null, messages: 4, inbound: 2, failed: 0, last_at: new Date(Date.now() - 600000).toISOString(), first_at: new Date(Date.now() - 900000).toISOString(), last_direction: 'out', last_kind: 'buttons', last_body: '*Booked.* Femtos Barbearia, Haircut, tomorrow at 10:30', bookings: 1, last_booking_status: 'confirmed', outcome: 'booked' },
  { phone: '351900000002', profile_name: 'Marta Nunes', linked_name: null, messages: 2, inbound: 1, failed: 1, last_at: new Date(Date.now() - 1800000).toISOString(), first_at: new Date(Date.now() - 1900000).toISOString(), last_direction: 'out', last_kind: 'failed', last_body: 'Hi Marta\n[WhatsApp 400 131026: undeliverable]', bookings: 0, last_booking_status: null, outcome: 'failed' },
  { phone: '351900000001', profile_name: 'Rui', linked_name: null, messages: 1, inbound: 1, failed: 0, last_at: new Date(Date.now() - 3600000).toISOString(), first_at: new Date(Date.now() - 3600000).toISOString(), last_direction: 'in', last_kind: 'text', last_body: 'Do you have anything Saturday morning?', bookings: 0, last_booking_status: null, outcome: 'unanswered' },
  { phone: '2348162438553', profile_name: 'boy', linked_name: 'Miles Farra', messages: 9, inbound: 4, failed: 0, last_at: new Date(Date.now() - 7200000).toISOString(), first_at: new Date(Date.now() - 9 * 86400000).toISOString(), last_direction: 'out', last_kind: 'template:daily', last_body: 'Today, 2 bookings', bookings: 0, last_booking_status: null, outcome: 'owners' },
  { phone: '351900000003', profile_name: 'Joao', linked_name: null, messages: 6, inbound: 3, failed: 0, last_at: new Date(Date.now() - 3 * 3600000).toISOString(), first_at: new Date(Date.now() - 4 * 3600000).toISOString(), last_direction: 'out', last_kind: 'text', last_body: 'No problem, _any time_.', bookings: 0, last_booking_status: null, outcome: 'talk' },
]
adminRpc.admin_wa_inbox = ({ p_search = null, p_view = null }) => {
  const q = String(p_search || '').toLowerCase()
  const found = WA_INBOX.filter((r) => !q || r.phone.includes(q.replace(/\D/g, '') || '@') || `${r.profile_name} ${r.linked_name || ''}`.toLowerCase().includes(q))
  const rows = found.filter((r) => !p_view || r.outcome === p_view)
  const n = (k) => found.filter((r) => r.outcome === k).length
  return {
    total: rows.length, rows,
    counts: { all: found.length, booked: n('booked'), failed: n('failed'), unanswered: n('unanswered'), owners: n('owners'), talk: n('talk') },
    numbers: { people_7d: 4, people_30d: 11, booked_30d: 3, booked_people_30d: 3, failed_7d: 1, calls_30d: 42, cost_30d: 1.52, agent_on: true, live: new URLSearchParams(window.location.search).get('walive') === '1', cap_eur: 5, today_eur: 0.42 },
  }
}
// admin4: calls and chat. ?callsquiet=1 is a period with no calls or chats at all.
adminRpc.admin_calls_chat = ({ p_days = 30 }) => {
  const quietNow = new URLSearchParams(window.location.search).get('callsquiet') === '1'
  const steps = p_days === 1 ? 24 : p_days
  const step = p_days === 1 ? 3600000 : 86400000
  const from = Date.now() - steps * step
  const series = Array.from({ length: steps }, (_, i) => ({ at: new Date(from + i * step).toISOString(), cur: quietNow ? 0 : [0, 1, 0, 2, 1, 0, 3][i % 7], prev: quietNow ? 0 : [1, 0, 0, 1, 0, 1, 1][i % 7] }))
  if (quietNow) return { days: p_days, country: null, updated_at: new Date().toISOString(), calls: { held: 0, held_prev: 0, video: 0, free: 0, free_prev: 0, free_booked: 0, client_waited: 0, team_waited: 0, nobody: 0, missed_prev: 0, booked: 0, guests: 0, series }, chat: { chats: 0, chats_prev: 0, from_client: 0, from_business: 0, offers: 0, asked: 0, answered: 0, answered_prev: 0, asked_prev: 0, median_min: null, median_prev: null, stops: 0, stops_prev: 0, stops_by_kind: { phone: 0, email: 0, handle: 0, link: 0 }, stops_by_side: { client: 0, business: 0 }, shared: 0, reads: 0 }, businesses: [] }
  return {
    days: p_days, country: null, updated_at: new Date().toISOString(),
    calls: { held: 18, held_prev: 11, video: 12, free: 9, free_prev: 4, free_booked: 4, client_waited: 2, team_waited: 1, nobody: 3, missed_prev: 4, booked: 26, guests: 2, series },
    chat: { chats: 41, chats_prev: 30, from_client: 96, from_business: 88, offers: 7, asked: 35, answered: 29, answered_prev: 20, asked_prev: 27, median_min: 38, median_prev: 65, stops: 6, stops_prev: 9, stops_by_kind: { phone: 4, email: 0, handle: 2, link: 0 }, stops_by_side: { client: 4, business: 2 }, shared: 1, reads: 2 },
    businesses: [
      { id: 'b3', name: 'Trimline Grooming Studio', city: 'Lagos', calls: 7, missed: 3, client_waited: 2, chats: 14, asked: 12, answered: 8, median_min: 190, stops: 4, activity: 28 },
      { id: 'b1', name: 'Femtos Barbearia', city: 'Lisbon', calls: 6, missed: 1, client_waited: 0, chats: 15, asked: 13, answered: 13, median_min: 22, stops: 1, activity: 23 },
      { id: 'b2', name: 'Nove Unhas', city: 'Porto', calls: 2, missed: 0, client_waited: 0, chats: 6, asked: 0, answered: 0, median_min: null, stops: 0, activity: 8 },
    ],
  }
}
adminRpc.admin_pulse = ({ p_days = 30, p_country = null }) => {
  const n = p_days === 1 ? 24 : p_days
  const step = p_days === 1 ? 3600000 : 86400000
  const from = Date.now() - n * step
  const empty = adminEmpty()
  const ng = p_country !== 'PT'
  const pt = p_country !== 'NG'
  const series = Array.from({ length: n }, (_, i) => ({ at: new Date(from + i * step).toISOString(), cur: empty ? 0 : (i * 7) % 5 + Math.floor(i / 6), prev: empty ? 0 : (i * 3) % 4 }))
  const cur = series.reduce((s, p) => s + p.cur, 0)
  const prev = series.reduce((s, p) => s + p.prev, 0)
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString()
  if (empty) return { days: p_days, country: p_country, timezone: p_country === 'NG' ? 'Africa/Lagos' : 'Europe/Lisbon', updated_at: new Date().toISOString(),
    bookings: { cur: 0, prev: 0, series, sources: [], value: [] }, conversion: { views: 0, views_prev: 0, booked: 0, booked_prev: 0, trend: [0, 0, 0, 0, 0, 0, 0, 0] },
    answer: { cur_min: null, prev_min: null, answered: 0 }, no_shows: { cur: 0, cur_of: 0, prev: 0, prev_of: 0 }, calls: { cur: 0, prev: 0, free_first: 0, video: 0 },
    stops: { cur: 0, prev: 0, by_kind: { phone: 0, email: 0, handle: 0, link: 0 }, by_side: { client: 0, business: 0 }, bookings: 0 },
    attention: { waiting: { count: 0, businesses: 0, oldest: null }, photos: { count: 0, businesses: 0, oldest: null }, tickets: { count: 0, urgent: 0, oldest: null }, verifications: { count: 0, oldest: null }, blocks: { count: 0, oldest: null }, messages: { count: 0, whatsapp: 0, email: 0, push: 0, oldest: null }, errors: { count: 0, times: 0, oldest: null } },
    slow: [], demand: [], platform: { live: 0, setup: 0, paused: 0, went_live: 0, went_live_prev: 0, people: 0, people_prev: 0, push_phones: 0 } }
  return { days: p_days, country: p_country, timezone: p_country === 'NG' ? 'Africa/Lagos' : 'Europe/Lisbon', updated_at: new Date().toISOString(),
    bookings: { cur, prev, series,
      sources: [{ source: 'web', cur: 164, prev: 98 }, { source: 'whatsapp', cur: 38, prev: 12 }, { source: 'manual', cur: 25, prev: 30 }, { source: 'google', cur: 0, prev: 0 }],
      value: [...(ng ? [{ currency: 'NGN', cur: 4250000, prev: 2100000 }] : []), ...(pt ? [{ currency: 'EUR', cur: 2140, prev: 2380 }] : [])] },
    conversion: { views: 8940, views_prev: 7100, booked: 277, booked_prev: 192, trend: [20, 25, 31, 30, 38, 40, 44, 49] },
    answer: { cur_min: 38, prev_min: 44, answered: 212 },
    no_shows: { cur: 9, cur_of: 224, prev: 6, prev_of: 171 },
    calls: { cur: 164, prev: 90, free_first: 61, video: 120 },
    stops: { cur: 23, prev: 31, by_kind: { phone: 14, email: 3, handle: 5, link: 1 }, by_side: { client: 9, business: 14 }, bookings: 17 },
    attention: { waiting: ng ? { count: 5, businesses: 3, oldest: ago(400) } : { count: 0, businesses: 0, oldest: null }, photos: { count: 6, businesses: 2, oldest: ago(95) },
      tickets: { count: 3, urgent: 1, oldest: ago(312) }, verifications: { count: 1, oldest: ago(1500) }, blocks: { count: 0, oldest: null },
      messages: { count: 4, whatsapp: 4, email: 0, push: 0, oldest: ago(2000) }, errors: { count: 2, times: 31, oldest: ago(9000) } },
    slow: ng ? [
      { id: 'sb1', name: "Adeola's Hair, Nails and Lash Studio, Lekki Phase 1", slug: 'adeolas-hair', city: 'Lagos', waiting: 3, oldest: ago(400), median_min: 245 },
      { id: 'sb2', name: 'Gele by Funmi', slug: 'gele-by-funmi', city: 'Lagos', waiting: 1, oldest: ago(135), median_min: 70 },
      { id: 'sb3', name: 'Osas Braids', slug: null, city: null, waiting: 1, oldest: ago(30), median_min: null },
    ] : [],
    demand: [
      ...(ng ? [{ code: 'lagos', name: 'Lagos', country: 'NG', searches: 1204, searches_prev: 920, empty: 373, live: 9 }, { code: 'abuja', name: 'Abuja', country: 'NG', searches: 212, searches_prev: 140, empty: 212, live: 0 }] : []),
      ...(pt ? [{ code: 'porto', name: 'Porto', country: 'PT', searches: 340, searches_prev: 360, empty: 41, live: 4 }, { code: 'lisbon', name: 'Lisbon', country: 'PT', searches: 118, searches_prev: 90, empty: 47, live: 1 }] : []),
    ],
    platform: { live: 14, setup: 6, paused: 1, went_live: 3, went_live_prev: 1, people: 212, people_prev: 140, push_phones: 41 } }
}
// admin3: Bookings and Businesses with filters, one of each in full, and search for Ctrl K.
const AGO = (min) => new Date(Date.now() - min * 60000).toISOString()
const BK3 = () => ADMIN_BOOKINGS.map((b, i) => ({ ...b, ref: `AB${String(i).padStart(6, '0')}`, business_id: i % 2 ? 'b3' : 'b1', city: i % 2 ? 'Lagos' : 'Lisbon', country: i % 2 ? 'NG' : 'PT',
  client_phone: i % 2 ? '+234 803 123 45' + String(i).padStart(2, '0') : null, requested_at: AGO(30 + i * 40), answered_at: b.status === 'pending' ? null : AGO(20 + i * 40), created_at: AGO(30 + i * 40) }))
adminRpc.admin_bookings_list = (a) => {
  if (adminEmpty()) return { total: 0, counts: { all: 0, coming: 0 }, rows: [] }
  const q = (a.p_search || '').toLowerCase()
  const base = BK3().filter((b) => (!q || JSON.stringify(b).toLowerCase().includes(q)) && (!a.p_source || b.source === a.p_source) && (!a.p_country || b.country === a.p_country))
  const hit = base.filter((b) => !a.p_status || b.status === a.p_status)
  const counts = { all: base.length, coming: base.filter((b) => ['pending', 'confirmed'].includes(b.status)).length }
  ;['pending', 'confirmed', 'completed', 'no_show', 'cancelled'].forEach((k) => { counts[k] = base.filter((b) => b.status === k).length })
  if (a.p_sort === 'waiting') hit.sort((x, y) => (y.status === 'pending') - (x.status === 'pending'))
  return { total: hit.length, counts, rows: hit.slice(a.p_offset || 0, (a.p_offset || 0) + (a.p_limit || 50)) }
}
adminRpc.admin_booking = (a) => {
  const b = BK3().find((x) => x.id === a.p_id) || BK3()[1]
  return { id: b.id, ref: b.ref, status: b.status, source: b.source, date: b.date, time: b.time, minutes: 45, mode: 'at_business', people: 1, price: b.price, currency: b.currency,
    timezone: b.country === 'NG' ? 'Africa/Lagos' : 'Europe/Lisbon', created_at: b.created_at, requested_at: b.requested_at, answered_at: b.answered_at, cancelled_at: null, cancelled_by: b.cancelled_by,
    service: b.service, staff: 'Tunde', business: { id: b.business_id, name: b.business, slug: 'lekki-cuts', country: b.country, city: b.city },
    client: { name: b.client_name, phone: b.client_phone, email: b.client_email, has_account: true, since: '2026-11-02T10:00:00Z', bookings_here: 3, bookings_all: 5 },
    alerts: [{ kind: 'booking_request', channel: 'email', status: 'sent', at: AGO(400) }, { kind: 'booking_request', channel: 'whatsapp', status: 'failed', at: AGO(395) }],
    chat: { messages: 4, last_at: AGO(100), stops: 2, stops_by_kind: { phone: 1, handle: 1 } }, payment: null,
    tickets: [{ id: 'st1', number: 1042, subject: 'Charged twice', status: 'open', side: 'client' }] }
}
const BZ3 = () => [
  { id: 'b3', name: 'Lekki Cuts', slug: 'lekki-cuts', city: 'Lagos', country: 'NG', stage: 'live', suspended: false, created_at: '2026-09-10T10:00:00Z', launched_at: '2026-09-12T10:00:00Z', owner_name: 'Tunde Bello', owner_email: 'tunde@lekki.ng', owner_last_in: AGO(2900),
    steps: { services: true, hours: true, description: true, photo: true, payouts: false, shared: true }, bookings_30d: 41, bookings_prev: 29, waiting: 3, oldest: AGO(400), median_min: 245, photos_live: 12, photos_review: 0 },
  { id: 'b4', name: 'Barbearia do Bolhao', slug: 'bolhao', city: 'Porto', country: 'PT', stage: 'live', suspended: false, created_at: '2026-10-10T10:00:00Z', launched_at: '2026-10-12T10:00:00Z', owner_name: 'Rui', owner_email: 'rui@b.pt', owner_last_in: AGO(30),
    steps: { services: true, hours: true, description: true, photo: true, payouts: true, shared: true }, bookings_30d: 64, bookings_prev: 64, waiting: 0, oldest: null, median_min: 6, photos_live: 9, photos_review: 3 },
  { id: 'b2', name: 'Nove Nails', slug: 'nove-nails', city: 'Porto', country: 'PT', stage: 'setup', suspended: false, created_at: '2026-11-24T10:00:00Z', launched_at: null, owner_name: 'Ines Costa', owner_email: 'ines@nove.pt', owner_last_in: null,
    steps: { services: true, hours: true, description: false, photo: false, payouts: false, shared: false }, bookings_30d: 2, bookings_prev: 3, waiting: 0, oldest: null, median_min: null, photos_live: 0, photos_review: 0 },
]
adminRpc.admin_businesses_list = (a) => {
  if (adminEmpty()) return { total: 0, counts: { all: 0, live: 0, setup: 0, paused: 0, demo: 0 }, rows: [] }
  const q = (a.p_search || '').toLowerCase()
  const base = BZ3().filter((b) => (!q || [b.name, b.city, b.owner_name, b.owner_email].some((v) => String(v || '').toLowerCase().includes(q))) && (!a.p_country || b.country === a.p_country))
  const hit = base.filter((b) => !a.p_stage || b.stage === a.p_stage)
  if (a.p_sort === 'name') hit.sort((x, y) => x.name.localeCompare(y.name))
  return { total: hit.length, counts: { all: base.length, live: base.filter((b) => b.stage === 'live').length, setup: base.filter((b) => b.stage === 'setup').length, paused: 0, demo: 1 }, rows: hit }
}
adminRpc.admin_business = (a) => {
  const b = BZ3().find((x) => x.id === a.p_id) || BZ3()[0]
  return { id: b.id, name: b.name, slug: b.slug, country: b.country, logo_url: null, city: b.city, stage: b.stage, created_at: b.created_at, launched_at: b.launched_at, suspended_at: null, suspended_reason: null,
    steps: b.steps, numbers: { bookings_30d: b.bookings_30d, bookings_prev: b.bookings_prev, all: 80, coming: 5, median_min: b.median_min, no_shows_90d: 1, done_90d: 41, cancelled_by_them_90d: 0 },
    waiting: { count: b.waiting, oldest: b.oldest, alerts: b.waiting * 3 }, owner: { name: b.owner_name, email: b.owner_email, phone: b.country === 'NG' ? '+234 803 555 0192' : null, last_in: b.owner_last_in, app: 'Android app 1.0.5' },
    team: 2, services: 4, trust: { reports_90d: 2, upheld: 1, warnings: 1, rating: 4.8, reviews: 23, verified: false, photos_live: b.photos_live, photos_review: b.photos_review, stops_30d: 3 } }
}
adminRpc.admin_find = (a) => {
  const q = String(a.p_q || '').toLowerCase()
  if (q.length < 2) return { bookings: [], businesses: [], people: [] }
  return {
    businesses: BZ3().filter((b) => b.name.toLowerCase().includes(q)).map((b) => ({ id: b.id, name: b.name, city: b.city, stage: b.stage })),
    bookings: BK3().filter((b) => b.client_name.toLowerCase().includes(q)).slice(0, 5).map((b) => ({ id: b.id, ref: b.ref, client: b.client_name, business: b.business, date: b.date, time: b.time, status: b.status })),
    people: ADMIN_PEOPLE.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q)).slice(0, 5).map((u) => ({ id: u.id, name: u.name, email: u.email })),
  }
}
adminRpc.admin_demand_place = ({ p_zone }) => (p_zone === 'Ibadan'
  ? { queries: [{ query: 'lash tech', times: 3 }, { query: 'lashes bodija', times: 1 }], busiest: 'Saturday', waiting: [{ created_at: new Date().toISOString(), query: 'lashes', email: 'tola@x.ng', phone: null }] }
  : { queries: [], busiest: null, waiting: [] })
// traffic1: a month of visits, a blog post that books, AI assistants and search as sources.
adminRpc.admin_traffic = ({ p_days = 30, p_country = null }) => {
  const day = (i) => new Date(Date.now() - (p_days - 1 - i) * 86400000).toISOString()
  return {
    days: p_days, country: p_country,
    totals: { visits: 1240, visits_prev: 980, views: 3410, views_prev: 2900, business: 520, business_prev: 400, booked: 38, booked_prev: 25, visitors: 1100, visitors_prev: 900 },
    series: Array.from({ length: p_days }, (_, i) => ({ at: day(i), cur: 30 + ((i * 7) % 19), prev: 24 + ((i * 5) % 13) })),
    groups: [{ group: 'business', views: 1800, views_prev: 1500, visits: 600, business: 600, booked: 30 }, { group: 'home', views: 900, views_prev: 800, visits: 450, business: 200, booked: 6 }, { group: 'blog', views: 300, views_prev: 0, visits: 120, business: 40, booked: 2 }, { group: 'legal', views: 60, views_prev: 70, visits: 5, business: 0, booked: 0 }],
    pages: [
      { path: '/', group: 'home', views: 900, views_prev: 800, visits: 450, business: 200, booked: 6 },
      { path: '/femtos-barbearia', group: 'business', views: 820, views_prev: 700, visits: 380, business: 380, booked: 21 },
      { path: '/blog/how-to-choose-a-barber-in-lisbon', group: 'blog', views: 300, views_prev: 0, visits: 120, business: 40, booked: 2 },
      { path: '/legal/privacy', group: 'legal', views: 60, views_prev: 70, visits: 0, business: 0, booked: 0 },
    ],
    sources: [{ source: 'google', visits: 500, visits_prev: 380, business: 220, booked: 14 }, { source: 'direct', visits: 330, visits_prev: 300, business: 150, booked: 12 }, { source: 'whatsapp', visits: 210, visits_prev: 170, business: 110, booked: 9 }, { source: 'chatgpt', visits: 60, visits_prev: 12, business: 20, booked: 2 }, { source: 'perplexity', visits: 20, visits_prev: 0, business: 4, booked: 0 }, { source: 'instagram', visits: 120, visits_prev: 118, business: 16, booked: 1 }],
    countries: [{ country: 'PT', visits: 800, visits_prev: 650 }, { country: 'NG', visits: 390, visits_prev: 300 }, { country: 'GB', visits: 30, visits_prev: 20 }, { country: '', visits: 20, visits_prev: 10 }],
    devices: { mobile: 930, desktop: 310 },
  }
}
adminRpc.admin_demand = ({ p_days = 30 }) => ({
  days: p_days, searches: 42, misses: 7, full: 3, people: 9, wishes: 2,
  by_channel: [{ channel: 'web', searches: 30, misses: 5 }, { channel: 'whatsapp', searches: 12, misses: 2 }],
  by_origin: [{ country: 'PT', searches: 25, misses: 3 }, { country: 'NG', searches: 14, misses: 2 }, { country: 'KE', searches: 3, misses: 2 }],
  by_place: [{ market: 'porto', zone: null, searches: 20, misses: 2 }, { market: 'lagos', zone: 'Lekki', searches: 12, misses: 4 }, { market: 'lisbon', zone: null, searches: 10, misses: 1 }],
  missed: [{ query: 'braids', market: 'porto', times: 3 }, { query: 'lash lift', market: 'lagos', times: 2 }],
  booked_out: [{ query: 'haircut', market: 'lagos', times: 3 }],
  // demand2: what the redesigned screen adds.
  found: 30, not_then: 2, countries: 3, waiting: 2, waiting_places: 2,
  not_then_list: [{ query: 'braids', market: 'lagos', times: 2 }],
  places: [
    { market: 'lagos', zone: 'Ibadan', searches: 4, waiting: 1, asked: [{ query: 'lash tech', times: 3 }, { query: 'lashes bodija', times: 1 }] },
    { market: 'porto', zone: 'Braga', searches: 2, waiting: 0, asked: [{ query: 'unhas de gel', times: 2 }] },
    { market: 'lagos', zone: 'Enugu', searches: 1, waiting: 0, asked: [{ query: 'braids', times: 1 }] },
  ],
  abroad: [{ country: 'KE', searches: 3, top_market: 'lagos' }, { country: 'GB', searches: 2, top_market: 'lisbon' }],
  latest_wishes: [
    { created_at: new Date(Date.now() - 3600000).toISOString(), query: null, market: null, zone: null, target_country: 'KE', origin_country: 'KE', email: null, phone: '+254712345678', told_at: null },
    { created_at: new Date(Date.now() - 86400000).toISOString(), query: 'braids', market: 'porto', zone: 'Bonfim', target_country: 'PT', origin_country: 'PT', email: 'ana@x.pt', phone: null, told_at: null },
  ],
})

// "What do you need?": three options for any words, a later time when asked for 21:00, nothing for "nothing".
const openDay = () => { const d = new Date(`${dk(1)}T12:00:00Z`).getUTCDay(); return d === 0 ? dk(2) : dk(1) }
const engineOption = (label, i, extra = {}) => ({ business_id: `b${i}`, business_name: ['Femtos Barbearia', 'Nove Unhas', 'Barba Rija'][i - 1], slug: 'femtos-barbearia', city: 'Porto', service_id: 's1', service_name: 'Haircut', people: 1, price: 18, price_per: 'booking', currency: 'EUR', mode: 'at_business', date: openDay(), time: ['10:00', '09:30', '11:00'][i - 1], km: i === 3 ? 1.2 : null, rating: i === 3 ? 4.8 : null, reviews: i === 3 ? 12 : 0, rebook_pct: i === 1 ? 70 : null, regular: false, label, ...extra })
const engineRpc = (name, args) => {
  // Browse, "Asked for this week": ?asked=1 gives three places in Nigeria.
  if (name === 'public_asked') return { data: quiet('asked') && args.p_country === 'NG' ? [{ zone: 'Ibadan', category: 'lashes_brows', searches: 23 }, { zone: 'Abeokuta', category: 'barbershop', searches: 14 }, { zone: 'Enugu', category: 'braids', searches: 11 }] : [], error: null }
  if (name === 'engine_popular') return { data: [{ category: 'barbershop', businesses: 2 }, { category: 'nails', businesses: 1 }], error: null }
  // The empty screens' numbers: a place with 14 misses and 6 waiting; a country with 121 searches, 9 asking.
  if (name === 'search_place_interest') return { data: new URLSearchParams(window.location.search).get('few') === '1' ? { missed: 0, waiting: 0 } : args.p_zone ? { missed: 14, waiting: 6 } : { missed: 121, waiting: 9 }, error: null }
  if (name !== 'engine_match') return null
  // A price limit nobody meets (under 10): nothing, so the box loosens it.
  if (args.p_max_price && args.p_max_price < 10) return { data: { options: [], later: [], matched: 0, offered: 0, words: ['haircut'] }, error: null }
  if (/nothing/.test(args.p_query || '')) return { data: { options: [], later: [], matched: 0, offered: 0, words: ['nothing'] }, error: null }
  // Offered, closed on the day asked: the next free time ahead.
  if (/closed/.test(args.p_query || '')) return { data: { options: [], later: [engineOption('later', 1, { date: openDay(), time: '09:00' })], matched: 0, offered: 1, ahead: true }, error: null }
  if (/booked out/.test(args.p_query || '')) return { data: { options: [], later: [], matched: 0, offered: 2, ahead: false }, error: null }
  if (args.p_at === '21:00') return { data: { options: [], later: [engineOption('later', 1, { time: '18:30' })], matched: 1, offered: 1 }, error: null }
  // One business only: no "Best match"; its other times and its other services that fit.
  if (/kids/.test(args.p_query || '')) return { data: { options: [engineOption('best', 1, { service_name: 'Haircut', area: 'Bonfim', minutes: 45, times: ['10:00', '10:30', '11:00', '15:00'], others: [{ service_id: 's9', service_name: 'Kids cut (under 12)', date: openDay(), time: '09:45', price: 12, minutes: 30 }] })], later: [], matched: 2, offered: 1 }, error: null }
  return { data: { options: [engineOption('best', 1, { people: args.p_people, service_name: 'Haircut', reliable: true, kept_pct: 98 }), engineOption('earliest', 2), engineOption('closest', 3)], later: [], matched: 3, offered: 3, soonest: !args.p_dates }, error: null }
}

// Live trips: minutes only, kept per booking for the page's lifetime.
const clockIn = (min) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + min * 60000))
const onWay = (minutes, guess = false) => ({ status: 'on_way', started_at: new Date(Date.now() - 3 * 60000).toISOString(), eta_at: new Date(Date.now() + minutes * 60000).toISOString(), eta_time: clockIn(minutes), minutes, late_minutes: 0, guess, by: 'Miles Farra', steps: { on_way: new Date(Date.now() - 3 * 60000).toISOString() } })
const TRIPS = quiet('trip') ? { hm2: onWay(12) } : {}
// Support: two tickets for whoever asks, and the admin queue with one ticket open in full.
const sAgo = (mins) => new Date(Date.now() - mins * 60000).toISOString()
const SUPPORT_ROWS = () => [
  { id: 'st1', number: 1042, subject: 'Haircut at Femtos Barbearia, 4 Oct', category: 'payment', status: 'waiting', side: 'client', created_at: sAgo(300), last_message_at: sAgo(120), unread: true, from_us: false, booking: { id: 'a1', business_name: 'Femtos Barbearia', service_name: 'Haircut', date: '2026-10-04', time: '15:00', status: 'completed' } },
  { id: 'st2', number: 1031, subject: 'Clients cannot see Saturday', category: 'bookings', status: 'resolved', side: 'business', created_at: sAgo(5000), last_message_at: sAgo(4000), unread: false, from_us: false, booking: null },
]
const SUPPORT_THREAD = [
  { id: 'sm1', from: 'you', mine: true, body: 'I was charged twice for this visit.', at: sAgo(300) },
  { id: 'sm2', from: 'support', mine: false, body: 'We checked: one charge and one hold that drops in 3 days.', at: sAgo(120) },
]
const ADMIN_TICKET = {
  ticket: { id: 'st1', number: 1042, subject: 'Haircut at Femtos Barbearia, 4 Oct', category: 'payment', priority: 1, status: 'open', side: 'client', outcome: null, created_at: sAgo(300), parent_id: null, children: [] },
  reporter: { name: 'Ana Silva', email: 'ana@x.pt', has_account: true, tickets: 1, upheld: 0, not_upheld: 0 },
  messages: [{ id: 'sm1', role: 'user', body: 'I was charged twice for this visit.', at: sAgo(300), author: 'Ana Silva' }, { id: 'sm3', role: 'note', body: 'Stripe shows one capture.', at: sAgo(200), author: 'Miles Farra' }],
  booking: { id: 'a1', date: '2026-10-04', time: '15:00', status: 'completed', service: 'Haircut', staff: 'Rui', mode: 'at_business', people: 1, client_name: 'Ana Silva', client_email: 'ana@x.pt', has_account: true, price: 18, currency: 'EUR', payment_status: 'paid', created_at: sAgo(5000), started: true, report_open: true },
  payment: { provider: 'stripe', method: 'card', amount: 18.49, currency: 'EUR', refunded: 0, pending_refunds: 0, refunds: [] },
  business: { id: 'b1', name: 'Femtos Barbearia', slug: 'femtos', is_active: true, suspended_at: null, owner_email: 'rui@femtos.pt', bookings_90d: 212, cancelled_by_business_90d: 3, no_shows_marked_90d: 5, reports_against: 1, upheld_against: 0, warnings: 0 },
  client: { has_account: true, bookings: 7, no_shows: 0, late_cancels: 1, warnings: 0 },
  actions: [],
}
const supportRpc = (name, args) => {
  const sp = new URLSearchParams(location.search)
  if (name === 'my_tickets') return { data: sp.has('notickets') ? { rows: [], unread: 0 } : { rows: SUPPORT_ROWS().filter((r) => r.side === args.p_side), unread: args.p_side === 'client' ? 1 : 0 }, error: null }
  if (['my_ticket', 'reply_ticket', 'close_ticket'].includes(name)) return { data: { ...SUPPORT_ROWS().find((r) => r.id === args.p_id), unread: false, can_reply: true, status: name === 'close_ticket' ? 'resolved' : 'waiting', messages: SUPPORT_THREAD }, error: null }
  if (name === 'open_ticket' || name === 'report_by_link') return { data: { id: 'st9', number: 1050, added: false }, error: null }
  if (name === 'tickets_by_link') return { data: { can_report: true, rows: [] }, error: null }
  if (name === 'my_business_suspension') return { data: sp.has('paused') ? { since: sAgo(60), reason: 'Two reports of charging outside LocAppoint this week.' } : null, error: null }
  if (name === 'admin_tickets') return { data: { total: 2, counts: { open: 2, urgent: 1, waiting: 0, resolved: 4 }, rows: [
    { id: 'st1', number: 1042, subject: 'Haircut at Femtos Barbearia, 4 Oct', category: 'payment', priority: 1, status: 'open', side: 'client', who: 'Ana Silva', email: 'ana@x.pt', guest: false, business_name: 'Femtos Barbearia', has_booking: true, last_from: 'user', last_message_at: sAgo(40), created_at: sAgo(300) },
    { id: 'st3', number: 1040, subject: 'Clients cannot see Saturday', category: 'bookings', priority: 3, status: 'open', side: 'business', who: 'Rui Costa', email: 'rui@femtos.pt', guest: false, business_name: 'Femtos Barbearia', has_booking: false, last_from: 'user', last_message_at: sAgo(900), created_at: sAgo(1000) },
  ] }, error: null }
  if (/^admin_(ticket|reply|update_ticket|refund|set_visit|warn|suspend|unsuspend|ask_other)$/.test(name)) return { data: ADMIN_TICKET, error: null }
  return null
}

// Blocks: one client blocked by Femtos, one block waiting for review in admin. ?blockedme=1 makes a
// client's booking fail the way a blocked client's does; ?phoned=1 gives Jameson a phone to block by.
if (new URLSearchParams(window.location.search).get('phoned') === '1') DATA.appointments[0].client_phone = '+351 912 000 222'
const BLOCKS = () => [{ id: 'bk1', name: 'Rui Costa', email: 'rui@x.pt', phone: '912000111', has_account: true, reason: 'no_shows', note: 'Three no-shows since August', status: 'active', review: 'pending', review_note: null, lifted_by: null, created_at: new Date(Date.now() - 86400000).toISOString() }]
const ADMIN_BLOCKS = () => ({ total: 1, counts: { pending: 1, kept: 2, lifted: 1 }, rows: [{ id: 'bk1', business_id: 'b1', business_name: 'Femtos Barbearia', slug: 'femtos-barbearia', name: 'Rui Costa', email: 'rui@x.pt', phone: '912000111', has_account: true, reason: 'no_shows', note: 'Three no-shows since August', status: 'active', review: 'pending', review_note: null, created_at: new Date(Date.now() - 86400000).toISOString(), ticket_id: null, flag: { recent: 4, active: 4, clients: 40, share: 10, flagged: true }, client: { bookings: 5, no_shows: 3, late_cancels: 0, cancelled: 1, blocked_elsewhere: 0 } }] })
const blockRpc = (name, args) => {
  // sheetalert1: ?bookerr=free3 is refused as a fourth free first call.
  if (name === 'book_appointment' && new URLSearchParams(window.location.search).get('bookerr') === 'free3') return { data: null, error: { code: 'P0001', message: 'You have already had 3 free first calls with Femtos Barbearia. Pick one of their other services.' } }
  if (name === 'book_appointment' && new URLSearchParams(window.location.search).get('blockedme') === '1') return { data: null, error: { code: 'P0001', hint: 'not_taking_you', message: 'This business is not taking online bookings from you. Contact them directly.' } }
  if (name === 'my_blocks' || name === 'unblock_client') return { data: name === 'unblock_client' ? BLOCKS().map((b) => ({ ...b, status: 'lifted', lifted_by: 'business' })) : BLOCKS(), error: null }
  if (name === 'block_client') return { data: BLOCKS(), error: null }
  if (name === 'booking_block') return { data: null, error: null }
  if (name === 'admin_blocks' || name === 'admin_review_block') return { data: ADMIN_BLOCKS(), error: null }
  if (name === 'admin_business_blocks') return { data: { recent: 4, active: 4, clients: 40, share: 10, flagged: true }, error: null }
  return null
}

// Reliability: Femtos holds the badge at 96. ?rel=new is a business under 10 bookings, ?rel=risk one under 85.
const relMode = () => new URLSearchParams(window.location.search).get('rel') || ''
const REL_CHECKS = { score: true, completed: true, email: true, phone: true, safety: true, active: true }
const MY_REL = () => {
  if (relMode() === 'new') return { score: 100, shown: false, bookings: 6, completed: 4, kept_pct: 100, parts: { kept: 40, showed: 25, answers: 20, clean: 15 }, counts: { cancels: 0, late_cancels: 0, excused: 0, no_shows: 0, requests: 0, late_requests: 0, reports: 0, safety: 0 }, checks: { ...REL_CHECKS, score: false, completed: false }, items: [], badge: false, weeks: [], removed: false }
  const risk = relMode() === 'risk'
  return {
    score: risk ? 82 : 96, shown: true, bookings: 48, completed: 41, kept_pct: risk ? 92 : 98,
    parts: { kept: risk ? 26.7 : 36.7, showed: 25, answers: risk ? 15.3 : 19.3, clean: 15 },
    counts: { cancels: risk ? 3 : 1, late_cancels: risk ? 1 : 0, excused: 1, no_shows: 0, requests: 14, late_requests: risk ? 2 : 1, reports: 0, safety: 0 },
    checks: risk ? { ...REL_CHECKS, score: false } : REL_CHECKS,
    items: [
      { kind: 'cancel', appointment_id: 'p1', date: dk(-10), time: '15:00', client_name: 'Jameson Clarke', at: new Date(Date.now() - 12 * 86400000).toISOString(), points: 3.3 },
      { kind: 'late_request', appointment_id: 'p2', date: dk(-4), time: '11:00', client_name: 'Ana Silva', at: new Date(Date.now() - 5 * 86400000).toISOString(), waited_hours: 19, points: 2.9 },
    ],
    badge: true, badge_since: '2026-08-20T03:33:00Z', below_since: risk ? new Date(Date.now() - 2 * 86400000).toISOString() : null, removed: false, removed_note: null,
    weeks: [88, 90, 93, 95, 94, 96, 97, risk ? 82 : 96].map((score, i) => ({ week: dk(-7 * (8 - i)), score, badge: score >= 90 })),
  }
}
const REL_MORE = () => (new URLSearchParams(window.location.search).get('relmore') === '1' ? [
  { business_id: 'b4', business_name: 'Trimline Grooming', slug: 'trimline-grooming', city: 'Lagos', score: 82, shown: true, bookings: 31, completed: 26, kept_pct: 90, parts: { kept: 28.4, showed: 25, answers: 13.6, clean: 15 }, counts: {}, badge: true, badge_since: '2026-09-01T03:33:00Z', below_since: new Date(Date.now() - 2 * 86400000).toISOString(), warned_at: new Date(Date.now() - 2 * 86400000).toISOString(), removed_at: null, removed_note: null, computed_at: new Date(Date.now() - 3600000).toISOString() },
  { business_id: 'b5', business_name: 'Corte Fino', slug: 'corte-fino', city: 'Lisbon', score: 74, shown: true, bookings: 22, completed: 18, kept_pct: 86, parts: { kept: 24, showed: 20, answers: 15, clean: 15 }, counts: {}, badge: false, badge_since: null, below_since: null, warned_at: null, removed_at: new Date(Date.now() - 6 * 86400000).toISOString(), removed_note: 'Charging clients outside LocAppoint, ticket 1050.', computed_at: new Date(Date.now() - 3600000).toISOString() },
] : [])
const ADMIN_REL = () => ({ total: 2 + REL_MORE().length, counts: { all: 2 + REL_MORE().length, badge: 1 + REL_MORE().filter((r) => r.badge).length, warned: REL_MORE().filter((r) => r.warned_at).length, removed: REL_MORE().filter((r) => r.removed_at).length, new: 1 }, rows: [...REL_MORE(),
  { business_id: 'b1', business_name: 'Femtos Barbearia', slug: 'femtos-barbearia', city: 'Lisbon', score: 96, shown: true, bookings: 48, completed: 41, kept_pct: 98, parts: { kept: 36.7, showed: 25, answers: 19.3, clean: 15 }, counts: MY_REL().counts, badge: true, badge_since: '2026-08-20T03:33:00Z', below_since: null, warned_at: null, removed_at: null, removed_note: null, computed_at: new Date(Date.now() - 3600000).toISOString() },
  { business_id: 'b2', business_name: 'Nove Unhas', slug: 'nove-unhas', city: 'Porto', score: 100, shown: false, bookings: 4, completed: 3, kept_pct: null, parts: { kept: 40, showed: 25, answers: 20, clean: 15 }, counts: {}, badge: false, badge_since: null, below_since: null, warned_at: null, removed_at: null, removed_note: null, computed_at: new Date(Date.now() - 3600000).toISOString() },
] })
// Verified: ?ver=sent has the ID done and the video in, ?ver=gold is verified, ?ver=nobiz has no address.
const verMode = () => new URLSearchParams(window.location.search).get('ver') || ''
const MY_VER = () => {
  const m = verMode()
  const idDone = m === 'sent' || m === 'gold'
  return {
    status: m === 'gold' ? 'approved' : m === 'sent' ? 'submitted' : 'none', gold: m === 'gold',
    identity: { status: idDone ? 'verified' : 'none', attempts: idDone ? 1 : 0, left: idDone ? 2 : 3, error: null, at: idDone ? '2026-10-06T10:00:00Z' : null },
    place: { kind: m === 'sent' ? 'video' : null, video: m === 'sent', video_at: m === 'sent' ? '2026-10-06T10:05:00Z' : null, call_at: null, has_address: m !== 'nobiz', address: m === 'nobiz' ? null : 'Rua Morais Soares 12' },
    verified_until: m === 'gold' ? '2027-10-06T10:00:00Z' : null, removed: false, paused: false,
  }
}
const ADMIN_VER = () => ({ total: 1, counts: { submitted: 1, approved: 0, rejected: 0, expired: 0, started: 2, all: 3 }, rows: [{ ...MY_VER(), status: 'submitted', identity: { status: 'verified', attempts: 1, left: 2 }, place: { kind: 'video', video: true, address: 'Rua Morais Soares 12' }, business_id: 'b1', business_name: 'Femtos Barbearia', city: 'Lisbon', phone: '+351912345678', owner_email: 'milesfarra@gmail.com', video_path: 'b1/1.mp4', reliable: true, score: 96, submitted_at: new Date(Date.now() - 7200000).toISOString() }] })
const verRpc = (name) => {
  if (name === 'my_verification') return { data: MY_VER(), error: null }
  if (name === 'submit_verification_place') return { data: { ...MY_VER(), place: { ...MY_VER().place, kind: 'video', video: true, video_at: new Date().toISOString() } }, error: null }
  if (name === 'admin_verifications') return { data: ADMIN_VER(), error: null }
  if (name === 'admin_review_verification' || name === 'admin_gold') return { data: { ...MY_VER(), delete_path: 'b1/1.mp4' }, error: null }
  return null
}

// WhatsApp in Settings: ?wa=linked is linked with one business on, ?wa=code has a code out, ?wa=stopped wrote STOP.
// window.__waLink() is the message with the code arriving. ?walive=1 makes the badge ask for WhatsApp.
let WA = null
const waState = () => {
  if (WA) return WA
  const m = new URLSearchParams(window.location.search).get('wa') || ''
  const linked = m === 'linked' || m === 'stopped' ? { ends: '678', since: '2026-10-07T10:00:00Z', stopped: m === 'stopped' } : null
  WA = { number: '15556461337', live: false, linked, code: m === 'code' ? { code: '482913', expires_at: new Date(Date.now() + 1800000).toISOString() } : null,
    businesses: [{ member_id: 'm1', business_id: 'b1', business_name: 'Femtos Barbearia', role: 'owner', on: m === 'linked' }] }
  return WA
}
window.__waLink = () => { const s = waState(); WA = { ...s, code: null, linked: { ends: '678', since: new Date().toISOString(), stopped: false } } }
// The WhatsApp agent: ?wabook=1 puts Book on WhatsApp on business pages (WhatsApp live); the admin sees two conversations.
const WA_MSGS = [['in', 'text', 'Book at Femtos Barbearia (femtos-barbearia)'], ['out', 'buttons', '*Book this?*\nFemtos Barbearia\nHaircut, tomorrow at 10:30'], ['in', 'interactive', 'Yes, book it [yes:abcdef012345]'], ['out', 'failed', 'Reminder\n[WhatsApp 400 131026: undeliverable]']]
// chat1a: ?chat=1 gives Jameson's booking (p1) an account and two messages; ?chatclosed=1 closes it.
// Sides: the business on its own bookings, the client on theirs.
DATA.booking_messages = []
if (new URLSearchParams(window.location.search).get('chat') === '1') {
  const p1 = DATA.appointments.find((x) => x.id === 'p1')
  if (p1) p1.client_id = 'u-jameson'
  const at = (min) => new Date(Date.now() - min * 60000).toISOString()
  DATA.booking_messages.push(
    { id: 'm1', appointment_id: 'p1', side: 'client', sender_name: 'Jameson', kind: 'text', body: 'Hi, is there parking near you?', created_at: at(50) },
    { id: 'm2', appointment_id: 'p1', side: 'business', sender_name: 'Miles Farra', kind: 'text', body: 'Yes, the garage on Rua Morais Soares, two minutes away.', created_at: at(45) },
    { id: 'm3', appointment_id: 'p1', side: 'client', sender_name: null, kind: 'event', body: 'Moved to Thu 26 Nov, 11:00.', payload: { event: 'moved' }, created_at: at(30) },
  )
}
// Tests add a message as if the other side wrote it: window.__chatPush({ ... }).
window.__chatPush = (m) => DATA.booking_messages.push({ created_at: new Date().toISOString(), kind: 'text', ...m })
// ?guestchat=1: the business wrote to the guest, Ana, about g1.
if (new URLSearchParams(window.location.search).get('guestchat') === '1') {
  DATA.booking_messages.push({ id: 'gm1', appointment_id: 'g1', side: 'business', sender_name: 'Miles Farra', kind: 'text', body: 'Hi Ana, bring a photo of the cut you want.', created_at: new Date(Date.now() - 900000).toISOString() })
}
// ?chatoffer=1: the business suggested Beard trim in the client's chat about on2.
if (new URLSearchParams(window.location.search).get('chatoffer') === '1') {
  DATA.booking_messages.push({ id: 'o1', appointment_id: 'on2', side: 'business', sender_name: 'Lawrence Philip', kind: 'offer', body: 'Suggested: Beard trim', payload: { service_id: 's2', service_name: 'Beard trim', price: 10, duration_minutes: 20, modes: ['at_business'], business_id: 'b1', slug: 'femtos-barbearia', currency: 'EUR', timezone: 'Europe/Lisbon' }, created_at: new Date(Date.now() - 600000).toISOString() })
}
if (new URLSearchParams(window.location.search).get('numshared') === '1') {
  for (const id of ['p1', 'on2']) DATA.booking_messages.push({ id: `ns-${id}`, appointment_id: id, side: 'business', sender_name: 'Femtos Barbearia', kind: 'event', body: 'Femtos Barbearia shared their number: +351912345678', payload: { event: 'number', side: 'business', phone: '+351912345678' }, created_at: new Date(Date.now() - 600000).toISOString() })
}
// call2: ?chatfiles=1 puts a PDF from the business and a photo from the client in the chats of p1 and
// on2. The chatfile function: a file named with "contact" is held for contact details, "unsafe" for
// content, "slow" never answers; any other is sent. window.__files holds what was asked.
if (new URLSearchParams(window.location.search).get('chatfiles') === '1') {
  for (const id of ['p1', 'on2']) {
    DATA.booking_messages.push(
      { id: `fp-${id}`, appointment_id: id, side: 'business', sender_name: 'Lawrence Philip', kind: 'file', body: 'Shared a file: Aftercare guide.pdf', payload: { file_id: `f-pdf-${id}`, name: 'Aftercare guide.pdf', mime: 'application/pdf', size: 482000 }, created_at: new Date(Date.now() - 1200000).toISOString() },
      { id: `fi-${id}`, appointment_id: id, side: 'client', sender_name: 'Ana Silva', kind: 'file', body: 'Shared a file: The cut I want.jpg', payload: { file_id: `f-img-${id}`, name: 'The cut I want.jpg', mime: 'image/jpeg', size: 1630000 }, created_at: new Date(Date.now() - 1100000).toISOString() },
    )
  }
}
window.__files = []
const chatFileFn = (body) => {
  window.__files.push(body)
  const say = (status, msg) => ({ data: null, error: { message: msg, context: { status, json: async () => ({ error: msg }) } } })
  const placed = window.__placed = window.__placed || {}
  if (body.action === 'start') {
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(body.mime)) return say(400, 'Send a PDF or a photo (JPG, PNG or WebP)')
    const id = `f${window.__files.length}x`
    placed[id] = body
    return { data: { file_id: id, name: body.name, path: `${body.appointment_id || 'g1'}/${id}`, upload_token: 't' }, error: null }
  }
  if (body.action === 'check') {
    const f = placed[body.file_id] || {}
    if (/slow/i.test(f.name)) return new Promise(() => {})
    if (/contact/i.test(f.name)) return { data: { state: 'held', reason: 'contact', said: 'This file has contact details, so LocAppoint did not send it.' }, error: null }
    if (/unsafe/i.test(f.name)) return { data: { state: 'held', reason: 'unsafe', said: "This file can't be shared in the chat, so LocAppoint did not send it." }, error: null }
    const own = DATA.appointments.some((x) => x.id === f.appointment_id)
    const m = { id: `fm${DATA.booking_messages.length + 1}x`, appointment_id: f.appointment_id || 'g1', side: own ? 'business' : 'client', sender_name: own ? 'Miles Farra' : 'Ana Silva', kind: 'file', body: `Shared a file: ${f.name}`, payload: { file_id: body.file_id, name: f.name, mime: f.mime, size: f.size }, created_at: new Date().toISOString() }
    DATA.booking_messages.push(m)
    return { data: { state: 'sent', message: m }, error: null }
  }
  if (body.action === 'open') {
    if (new URLSearchParams(window.location.search).get('filesgone') === '1') return say(410, 'This file has been deleted. Files are kept for 90 days after the booking.')
    return { data: { url: `/brand/loca-app-icon.svg?file=${body.file_id}`, name: 'file', mime: 'image/jpeg' }, error: null }
  }
  if (body.action === 'list') {
    const files = DATA.booking_messages.filter((m) => m.kind === 'file' && m.appointment_id === 'on2').map((m) => ({ id: m.payload.file_id, name: m.payload.name, mime: m.payload.mime, size: m.payload.size, side: m.side, sender_name: m.sender_name, created_at: m.created_at }))
    return { data: { files, open: true }, error: null }
  }
  return say(400, 'Unknown action')
}
const chatRpc = (name, args) => {
  // chat2a: ?unread=N gives every asked booking N unread messages.
  if (name === 'chat_unread') {
    const n = Number(new URLSearchParams(window.location.search).get('unread')) || 0
    return { data: (args.p_ids || []).map((x) => ({ appointment_id: x, unread: n })), error: null }
  }
  // chat2b: the guest's link path. Any token of 32 or more characters is Ana's booking, g1.
  if (['chat_info_link', 'chat_send_link', 'chat_messages_link', 'chat_read_link'].includes(name)) {
    if (String(args.p_token || '').length < 32) return { data: name === 'chat_messages_link' ? [] : { error: 'not_found' }, error: null }
    const g = guestBooking()
    if (name === 'chat_read_link') return { data: null, error: null }
    if (name === 'chat_messages_link') return { data: DATA.booking_messages.filter((m) => m.appointment_id === 'g1' && (!args.p_after || m.created_at > args.p_after)), error: null }
    if (name === 'chat_send_link') {
      const m = { id: `g${DATA.booking_messages.length + 1}x`, appointment_id: 'g1', side: 'client', sender_name: g.client_name, kind: 'text', body: String(args.p_body).trim(), created_at: new Date().toISOString() }
      DATA.booking_messages.push(m)
      return { data: m, error: null }
    }
    return { data: {
      appointment_id: 'g1', business_id: 'b1', service_id: 's1', staff_id: 'm1', currency: 'EUR', side: 'client', open: true, state: 'open', has_account: false, client_email: g.client_email, via_link: true,
      closes_at: new Date(Date.now() + 40 * 3600000).toISOString(), status: g.status, client_name: g.client_name, staff_name: 'Miles Farra', business_name: 'Femtos Barbearia', business_slug: 'femtos-barbearia',
      logo_url: null, timezone: 'Europe/Lisbon', service_name: 'Haircut', date: g.appointment_date, time: '10:00', minutes: 30, mode: 'at_business', people: 1, call_room: false, call_ways: ['video', 'audio'],
      unread: DATA.booking_messages.filter((m) => m.appointment_id === 'g1' && m.side === 'business').length,
      number_shared: false, my_number: '+351933444555',
    }, error: null }
  }
  // chat2c: sharing with a report, and Support reading a shared chat (?chatshared=0 for not shared).
  if (name === 'chat_share' || name === 'chat_share_link') return { data: true, error: null }
  // contact2a: the owner shares the business number, as the server does it: one note in the chat.
  if (name === 'chat_share_number_link') {
    const m = { id: `ng${DATA.booking_messages.length + 1}x`, appointment_id: 'g1', side: 'client', sender_name: 'Ana Silva', kind: 'event', body: 'Ana Silva shared their number: +351933444555', payload: { event: 'number', side: 'client', phone: '+351933444555' }, created_at: new Date().toISOString() }
    DATA.booking_messages.push(m)
    return { data: m, error: null }
  }
  if (name === 'chat_share_number') {
    const biz = DATA.appointments.some((x) => x.id === args.p_appointment)
    const who = biz ? 'Femtos Barbearia' : 'Ana Silva'
    const phone = biz ? '+351912345678' : '+351911222333'
    const m = { id: `n${DATA.booking_messages.length + 1}x`, appointment_id: args.p_appointment, side: biz ? 'business' : 'client', sender_name: who, kind: 'event', body: `${who} shared their number: ${phone}`, payload: { event: 'number', side: biz ? 'business' : 'client', phone }, created_at: new Date().toISOString() }
    DATA.booking_messages.push(m)
    return { data: m, error: null }
  }
  // admin2: whether the chat was shared, without reading it. ?chatshared=0 keeps it private.
  if (name === 'admin_ticket_chat_state') {
    const shared = new URLSearchParams(window.location.search).get('chatshared') !== '0'
    return { data: { booking: args.p_ticket !== 'st3', shared, shared_at: shared ? new Date(Date.now() - 3600000).toISOString() : null, messages: 2, reads: shared ? [{ at: new Date(Date.now() - 1800000).toISOString(), by: 'Vincent' }] : [] }, error: null }
  }
  if (name === 'admin_ticket_chat') {
    if (new URLSearchParams(window.location.search).get('chatshared') === '0') return { data: { shared: false }, error: null }
    return { data: { shared: true, stops: [{ side: 'business', kind: 'phone', at: new Date(Date.now() - 7100000).toISOString() }], messages: [
      { side: 'client', name: 'Ana Silva', kind: 'text', body: 'He never turned up and will not answer.', at: new Date(Date.now() - 7200000).toISOString() },
      { side: 'business', name: 'Miles Farra', kind: 'text', body: 'I waited 20 minutes.', at: new Date(Date.now() - 7000000).toISOString() },
    ], reads: [{ at: new Date().toISOString(), by: 'Joseey' }] }, error: null }
  }
  if (!['chat_info', 'chat_send', 'chat_read', 'chat_offer'].includes(name)) return null
  const id = args.p_appointment
  const a = DATA.appointments.find((x) => x.id === id) || DATA.my_appointments.find((x) => x.id === id)
  if (!a) return { data: { error: 'not_yours' }, error: null }
  // call2: in a call as the business (?callrole=member), the call's booking is the business's.
  const side = DATA.appointments.some((x) => x.id === id) || new URLSearchParams(window.location.search).get('callrole') === 'member' ? 'business' : 'client'
  const closed = new URLSearchParams(window.location.search).get('chatclosed') === '1'
  if (name === 'chat_read') return { data: null, error: null }
  if (name === 'chat_offer') {
    const s = DATA.services.find((x) => x.id === args.p_service)
    const m = { id: `o${DATA.booking_messages.length + 1}x`, appointment_id: id, side: 'business', sender_name: 'Miles Farra', kind: 'offer', body: `Suggested: ${s.service_name}`, payload: { service_id: s.id, service_name: s.service_name, price: s.price, duration_minutes: s.duration_minutes, modes: s.modes || ['at_business'], business_id: 'b1', slug: 'femtos-barbearia', currency: 'EUR', timezone: 'Europe/Lisbon' }, created_at: new Date().toISOString() }
    DATA.booking_messages.push(m)
    return { data: m, error: null }
  }
  if (name === 'chat_send') {
    if (closed) return { data: null, error: { code: 'P0001', message: 'This chat is closed. Write to us from the booking instead.' } }
    const m = { id: `m${DATA.booking_messages.length + 1}x`, appointment_id: id, side, sender_name: side === 'business' ? 'Miles Farra' : 'Ana Silva', kind: 'text', body: String(args.p_body).trim(), created_at: new Date().toISOString() }
    DATA.booking_messages.push(m)
    return { data: m, error: null }
  }
  const closes = new Date(Date.now() + (closed ? -3600000 : 20 * 3600000)).toISOString()
  return { data: {
    appointment_id: id, business_id: 'b1', service_id: a.service_id || a.services?.id || 's1', staff_id: a.staff_id || null, currency: 'EUR', side, open: !closed && ['confirmed', 'completed', 'no_show'].includes(a.status), state: closed ? 'closed' : a.status === 'pending' ? 'not_confirmed' : 'open', closes_at: closes,
    status: a.status, client_name: a.client_name || 'Ana Silva', staff_name: side === 'client' ? 'Lawrence Philip' : 'Miles Farra', business_name: 'Femtos Barbearia', business_slug: 'femtos-barbearia', logo_url: null, timezone: 'Europe/Lisbon',
    service_name: a.services?.service_name || 'Haircut', date: a.appointment_date, time: String(a.appointment_time).slice(0, 5), minutes: a.duration_minutes || 30, mode: a.mode || 'at_business', people: a.people || 1,
    call_room: a.mode === 'online', call_ways: ['video', 'audio'], unread: 0,
    number_shared: new URLSearchParams(window.location.search).get('numshared') === '1' && side === 'business', my_number: side === 'business' ? '+351912345678' : '+351911222333',
    is_owner: side === 'business', blocked: side === 'business' && new URLSearchParams(window.location.search).get('chatblocked') === '1',
  }, error: null }
}

const waRpc = (name, args) => {
  // contact2b: a client's phone and email, as the server gives them. ?privatecontact=1 makes p1 a client
  // who booked through LocAppoint and has not shared: private, with only an opaque reference.
  if (name === 'booking_contacts') {
    const priv = new URLSearchParams(window.location.search).get('privatecontact') === '1'
    return { data: (args?.p_ids || []).map((id) => {
      const a = [...DATA.appointments, ...DATA.my_appointments].find((x) => x.id === id) || {}
      if (priv && id === 'p1') return { id, client_phone: null, client_email: null, contact_private: true, client_ref: 'k:p1ref' }
      return { id, client_phone: a.client_phone || null, client_email: a.client_email || null, contact_private: false, client_ref: `k:${id}` }
    }), error: null }
  }
  if (name === 'my_booking_ids') return { data: DATA.my_appointments.map((a) => a.id), error: null }
  // contact1: the owner's own contact details, read through business_contact (the columns are closed).
  if (name === 'business_contact') {
    const b = DATA.businesses.find((x) => x.id === args?.p_business)
    return { data: b ? { phone: b.phone ?? null, whatsapp: b.whatsapp ?? null, email: b.email ?? null } : null, error: null }
  }
  // board1: ?board=5 gives five live free times (two tomorrow), ?board=3 too few for the board.
  if (name === 'front_board') {
    const n = Number(new URLSearchParams(window.location.search).get('board') || 0)
    const rows = [['Fade and beard', 'Bonfim', 'femtos-barbearia', '16:30', true], ['Gel nails', 'Cedofeita', 'unha-studio', '17:00', true], ['Massage', 'Foz', 'calma-spa', '17:45', true], ['Brows', 'Baixa', 'olhar', '09:15', false], ['Cut', 'Boavista', 'corte-certo', '10:00', false]]
      .slice(0, n).map(([service, area, slug, time, today], i) => ({ business_name: `Place ${i + 1}`, slug, area, currency: 'EUR', service_id: `s${i}`, service_name: service, price: 15 + i * 5, mode: 'at_business', date: today ? '2026-11-26' : '2026-11-27', time, today }))
    return { data: rows, error: null }
  }
  // waweb1: ?waweb=1 turns the WhatsApp offer on in the booking sheet; the opt-in is recorded.
  if (name === 'wa_web_optin') return { data: new URLSearchParams(window.location.search).get('waweb') === '1', error: null }
  if (name === 'booking_wa_opt_in') return { data: true, error: null }
  if (name === 'wa_book_number') return { data: new URLSearchParams(window.location.search).get('wabook') === '1' ? '15556461337' : null, error: null }
  if (name === 'admin_wa_threads') return { data: { total: 2, rows: [
    { phone: '351911222333', profile_name: 'Ana', linked_name: null, messages: 4, inbound: 2, last_at: new Date(Date.now() - 600000).toISOString(), last_body: 'Reminder', bookings: 1 },
    { phone: '2348162438553', profile_name: 'boy', linked_name: 'Miles Farra', messages: 9, inbound: 4, last_at: new Date(Date.now() - 7200000).toISOString(), last_body: 'Today, 2 bookings', bookings: 0 }] }, error: null }
  if (name === 'admin_wa_thread') return { data: { phone: args.p_phone, messages: WA_MSGS.map(([direction, kind, body], i) => ({ direction, kind, body, at: new Date(Date.now() - (9 - i) * 60000).toISOString() })),
    bookings: [{ id: 'x1', status: 'confirmed', business_name: 'Femtos Barbearia', service_name: 'Haircut', date: '2026-10-09', time: '10:30', payment_status: 'at_visit' }] }, error: null }
  if (name === 'my_whatsapp') return { data: waState(), error: null }
  if (name === 'wa_link_start') { WA = { ...waState(), code: { code: '482913', expires_at: new Date(Date.now() + 1800000).toISOString() } }; return { data: WA, error: null } }
  if (name === 'wa_unlink') { WA = { ...waState(), linked: null, code: null, businesses: waState().businesses.map((b) => ({ ...b, on: false })) }; return { data: WA, error: null } }
  if (name === 'wa_set_alerts') {
    if (!waState().linked) return { data: null, error: { code: '22023', message: 'Link your WhatsApp first' } }
    WA = { ...waState(), businesses: waState().businesses.map((b) => (b.member_id === args.p_member ? { ...b, on: Boolean(args.p_on) } : b)) }
    return { data: WA, error: null }
  }
  return null
}

const relRpc = (name, args) => {
  if (name === 'my_reliability') return { data: { ...MY_REL(), wa_live: new URLSearchParams(window.location.search).get('walive') === '1' }, error: null }
  if (name === 'business_trust') return { data: relMode() === 'none' ? [] : [{ business_id: 'b1', reliable: true, kept_pct: 98, verified: true }], error: null }
  if (name === 'admin_reliability') return { data: ADMIN_REL(), error: null }
  if (['admin_reliability_business', 'admin_badge', 'admin_excuse_cancellation'].includes(name)) {
    // adminfix2: each business as itself. b2 is new, b4 at risk, b5 had its badge removed.
    const id = args?.p_business
    const row = ADMIN_REL().rows.find((r) => r.business_id === id)
    if (id === 'b2') return { data: { score: 100, shown: false, bookings: 4, completed: 3, kept_pct: null, parts: row.parts, counts: {}, checks: { ...REL_CHECKS, score: false, completed: false }, items: [], badge: false, removed_at: null, excused: [] }, error: null }
    if (row && id !== 'b1') return { data: { ...MY_REL(), ...row, checks: { ...REL_CHECKS, score: row.score >= 90 }, items: MY_REL().items, excused: [] }, error: null }
    return { data: { ...MY_REL(), removed_at: null, excused: [{ appointment_id: 'p0', client_name: 'Rita Sousa', date: dk(-30), note: 'Hospital stay, letter in ticket 1042.' }] }, error: null }
  }
  return null
}

const tripRpc = (name, args) => {
  if (name === 'my_trips') return { data: (args?.p_ids || []).filter((id) => TRIPS[id]).map((id) => ({ appointment_id: id, trip: TRIPS[id] })), error: null }
  if (name === 'trip_by_link') return { data: null, error: null }
  return null
}
// The call function: ?callstate=open (default), early, ended, slow (never answers), joinslow (join never answers).
// ?callways=audio or video: the service allows only that way in.
// ring1: realtime like Supabase's: a channel hears the inserts and updates of its table that pass its
// filter (col=eq.value). window.__rt(table, event, row) sends one, as the database would.
const channels = new Set()
const fakeChannel = (name) => {
  const c = { name, listeners: [], on(type, opts, fn) { if (type === 'postgres_changes') c.listeners.push({ ...opts, fn }); return c }, subscribe() { channels.add(c); return c }, unsubscribe() { channels.delete(c) } }
  return c
}
const passes = (filter, row) => { if (!filter) return true; const m = /^(\w+)=eq\.(.+)$/.exec(filter); return !m || String(row[m[1]]) === m[2] }
const broadcast = (table, event, row) => channels.forEach((c) => c.listeners.forEach((l) => { if (l.table === table && (l.event === event || l.event === '*') && passes(l.filter, row)) l.fn({ eventType: event, new: { ...row } }) }))
window.__rt = broadcast
// The rings of the signed-in person (u1). ?ring=1 opens a page with one ringing; window.__ringNow()
// rings now; window.__ringEnd(reason) ends it as another tab or the server would.
const ringRow = (extra = {}) => {
  const at = Date.now()
  return { id: `ring-${++seq}`, appointment_id: 'on2', recipient_user: 'u1', side: 'business', from_side: 'client', from_name: 'Ana Silva', service_name: 'Haircut', at_time: '15:00', created_at: new Date(at).toISOString(), expires_at: new Date(at + 45000).toISOString(), ended_at: null, end_reason: null, ...extra }
}
DATA.call_rings = new URLSearchParams(window.location.search).get('ring') === '1' ? [ringRow()] : []
// ?missed=1: a missed call waits in the bell, for each side.
if (new URLSearchParams(window.location.search).get('missed') === '1') {
  const dk0 = new Date().toISOString().slice(0, 10)
  DATA.inbox.unshift(
    { id: 'm1', user_id: 'u1', audience: 'business', kind: 'call_missed', appointment_id: 'on2', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 2 * 60000).toISOString(), payload: { from_name: 'Ana Silva', client_name: 'Ana Silva', business_name: 'Femtos Barbearia', service_name: 'Haircut', date: dk0, time: '15:00' } },
    { id: 'm2', user_id: 'u1', audience: 'client', kind: 'call_missed', appointment_id: 'c1', business_id: 'b1', read_at: null, created_at: new Date(Date.now() - 2 * 60000).toISOString(), payload: { from_name: 'Rui', client_name: 'Miles Farra', business_name: 'Femtos Barbearia', service_name: 'Beard trim', date: dk0, time: '16:00' } })
}
window.__ringNow = (extra) => { const r = ringRow(extra); DATA.call_rings.push(r); broadcast('call_rings', 'INSERT', r); return r.id }
const endFakeRing = (r, reason) => { Object.assign(r, { ended_at: new Date().toISOString(), end_reason: reason }); broadcast('call_rings', 'UPDATE', r); if (['cancelled', 'expired'].includes(reason)) (window.__missed = window.__missed || []).push(r.id) }
window.__ringEnd = (reason = 'answered') => (DATA.call_rings || []).filter((r) => !r.ended_at).forEach((r) => endFakeRing(r, reason))
const ringRpc = (name, args) => {
  if (name !== 'call_ring_end') return null
  const r = (DATA.call_rings || []).find((x) => x.id === args.p_ring && x.recipient_user === 'u1')
  if (!r || r.ended_at || !['answered', 'declined'].includes(args.p_reason)) return { data: false, error: null }
  if (args.p_reason === 'declined') endFakeRing(r, 'declined')
  else DATA.call_rings.filter((x) => x.appointment_id === r.appointment_id && x.side === r.side && !x.ended_at).forEach((x) => endFakeRing(x, 'answered'))
  return { data: true, error: null }
}

const callFn = (body) => {
  const state = new URLSearchParams(window.location.search).get('callstate') || 'open'
  if (state === 'slow' || (state === 'joinslow' && body.action === 'join')) return new Promise(() => {})
  const now = Date.now()
  const starts = state === 'early' ? now + 60 * 60000 : state === 'ended' ? now - 60 * 60000 : now + 6 * 60000
  const iso = (ms) => new Date(ms).toISOString()
  const entry = {
    appointment_id: 'on2', role: 'client', name: 'Ana Silva', other_name: 'Lawrence Philip', business_name: 'Femtos Barbearia', service_name: 'Hairlook Call',
    ways: (new URLSearchParams(window.location.search).get('callways') || 'video,audio').split(','),
    state: state === 'joinslow' ? 'open' : state, opens_at: iso(starts - 10 * 60000), starts_at: iso(starts), ends_at: iso(starts + 15 * 60000), closes_at: iso(starts + 30 * 60000),
  }
  // calltime1: ?calllate=N puts the booked end N minutes away (fixed for the page); a paid call ends
  // there plus any added minutes. ?callrole=member is the business; ?callnext=M puts its next booking
  // M minutes after the booked end. window.__callExtra holds the minutes added so far.
  const q = new URLSearchParams(window.location.search)
  const late = Number(q.get('calllate'))
  window.__callExtra = window.__callExtra || 0
  if (late) {
    window.__callEnd = window.__callEnd || now + late * 60000
    const end = window.__callEnd
    Object.assign(entry, { starts_at: iso(end - 15 * 60000), ends_at: iso(end), closes_at: iso(end + window.__callExtra * 60000), extra_minutes: window.__callExtra })
  } else {
    Object.assign(entry, { closes_at: entry.ends_at, extra_minutes: window.__callExtra })
  }
  const nextGap = q.has('callnext') ? Number(q.get('callnext')) : null
  if (q.get('callrole') === 'member') {
    const room = nextGap === null ? 10 : nextGap - window.__callExtra
    Object.assign(entry, { role: 'member', name: 'Lawrence Philip', other_name: 'Ana Silva', can_add: Math.max(0, Math.min(10 - window.__callExtra, room)), next_at: nextGap === null ? null : iso(Date.parse(entry.ends_at) + nextGap * 60000) })
  } else entry.can_add = 0
  if (body.action === 'add_time') {
    const m = Number(body.minutes)
    const refuse = (msg) => ({ data: null, error: { message: msg, context: { status: 409, json: async () => ({ error: msg }) } } })
    if (entry.role !== 'member') return refuse('Only the business can add time')
    if (window.__callExtra + m > 10) return refuse('You can add 10 minutes at most')
    if (m > entry.can_add) return refuse('Your next booking starts too soon for that')
    window.__callExtra += m
    return callFn({ action: 'status' })
  }
  // contact2d: ?callkind=visit is a visit's call: audio only, open from 2 hours before to 1 hour after.
  if (new URLSearchParams(window.location.search).get('callkind') === 'visit') {
    const s = state === 'early' ? now + 3 * 3600000 : state === 'ended' ? now - 3 * 3600000 : now + 60 * 60000
    Object.assign(entry, { kind: 'visit', ways: ['audio'], service_name: 'Haircut', opens_at: iso(s - 2 * 3600000), starts_at: iso(s), ends_at: iso(s + 30 * 60000), closes_at: iso(s + 90 * 60000) })
  }
  // contact2c: ?callfree=1 is a free first call: it ends at its cap, with no time after.
  if (new URLSearchParams(window.location.search).get('callfree') === '1') Object.assign(entry, { free_minutes: 15, closes_at: entry.ends_at, can_add: 0 })
  // call1c: a guest's link (64 c's) is a guest; guests live in window.__guests for the page's life.
  const asGuest = typeof body.token === 'string' && body.token.startsWith('cccc')
  if (asGuest) Object.assign(entry, { role: 'guest', name: 'mum', other_name: 'Ana Silva and Lawrence Philip' })
  if (['guests', 'invite', 'uninvite'].includes(body.action)) {
    if (asGuest) return { data: null, error: { message: 'no', context: { status: 403, json: async () => ({ error: 'Only the client and the business can invite people' }) } } }
    window.__guests = window.__guests || []
    if (body.action === 'invite') {
      const email = String(body.email || '').toLowerCase()
      const refuse = (msg) => ({ data: null, error: { message: msg, context: { status: 409, json: async () => ({ error: msg }) } } })
      if (window.__guests.some((g) => g.email === email)) return refuse('They are already invited')
      if (window.__guests.length >= 2) return refuse('This call is full: 4 people at most, so 2 guests')
      window.__guests.push({ id: `00000000-0000-4000-8000-00000000000${window.__guests.length + 1}`, email, invited_by: 'client', by_name: 'Ana Silva', joined: false })
    }
    if (body.action === 'uninvite') window.__guests = window.__guests.filter((g) => g.id !== body.guest_id)
    return { data: { guests: window.__guests, max: 2 }, error: null }
  }
  // ring1: the caller hung up before anyone answered: the other side's rings end as missed calls.
  if (body.action === 'hangup') {
    const live = (DATA.call_rings || []).filter((r) => r.appointment_id === entry.appointment_id && !r.ended_at)
    live.forEach((r) => endFakeRing(r, 'cancelled'))
    return { data: { stopped: live.length }, error: null }
  }
  // callfix1: ?room= lets the join through, into the fake RealtimeKit room; ?calllate=N puts the call N minutes from its end.
  if (body.action === 'join' && new URLSearchParams(window.location.search).get('room')) return { data: { auth_token: `fake-${body.way}-${Date.now()}` }, error: null }
  if (body.action === 'join') return { data: null, error: { message: 'Calls are not switched on yet', context: { status: 503, json: async () => ({ error: 'Calls are not switched on yet. Try again soon.' }) } } }
  return { data: { ...entry, live: new URLSearchParams(window.location.search).get('calllive') === '1' ? 1 : 0, ready: true }, error: null }
}

const tripFn = (body) => {
  const id = body.appointment_id
  if (body.action === 'start') {
    if (body.lat === undefined && !body.minutes) return { data: { need_minutes: true }, error: null }
    TRIPS[id] = onWay(body.minutes || 14, Boolean(body.minutes))
    return { data: { trip: TRIPS[id] }, error: null }
  }
  if (body.action === 'arrive' && TRIPS[id]) {
    TRIPS[id] = { ...TRIPS[id], status: 'arrived', ended_at: new Date().toISOString(), minutes: null, steps: { ...TRIPS[id].steps, arrived: new Date().toISOString() } }
    return { data: { trip: TRIPS[id] }, error: null }
  }
  if (body.action === 'stop') { delete TRIPS[id]; return { data: { trip: null }, error: null } }
  return { data: { trip: TRIPS[id] || null }, error: null }
}
// gallery1: ?gallery=1 seeds the work gallery (two live photos with services, one live without, one in
// review, one stopped for a number, one checking); ?gallerybig=1 adds four more live ones, so the public
// page shows "+N more". ?galleryfirst=1 is a new business: nothing approved yet. Photos point at the brand icon.
const PHOTO = (id, state, extra = {}) => ({ id, business_id: 'b1', service_id: null, inbox_path: `b1/${id}.jpg`, public_path: state === 'live' ? `b1/${id}.jpg` : null, width: 1200, height: 1200, sort_order: 0, state, reason: null, asked_review: false, created_at: new Date().toISOString(), ...extra })
DATA.business_photos = quiet('gallery') || quiet('gallerybig') ? [
  PHOTO('g1', 'live', { service_id: 's1', sort_order: 0 }),
  PHOTO('g2', 'live', { service_id: 's2', sort_order: 1 }),
  PHOTO('g3', 'live', { sort_order: 2 }),
  PHOTO('g4', 'review', { service_id: 's1', sort_order: 3 }),
  PHOTO('g5', 'stopped', { reason: 'contact', sort_order: 4 }),
  PHOTO('g6', 'checking', { sort_order: 5 }),
  ...(quiet('gallerycontact') ? [PHOTO('g6c', 'review', { sort_order: 6 }), PHOTO('g6d', 'review', { sort_order: 7 })] : []),
  ...(quiet('gallerybig') ? ['g7', 'g8', 'g9', 'g10'].map((id, i) => PHOTO(id, 'live', { service_id: 's1', sort_order: 6 + i })) : []),
] : []
const GAL = () => DATA.business_photos.filter((p) => p.state !== 'removed').sort((a, b) => a.sort_order - b.sort_order)
  .map((p) => ({ ...p, service_name: DATA.services.find((s) => s.id === p.service_id)?.service_name || null }))
const galleryRpc = (name, args) => {
  const find = (id) => DATA.business_photos.find((p) => p.id === id)
  if (name === 'gallery_mine') return { data: { max: 12, trusted: !quiet('galleryfirst'), photos: GAL() }, error: null }
  if (name === 'gallery_add') {
    if (GAL().length >= 12) return { data: null, error: { code: '22023', message: 'Your gallery is full: 12 photos. Delete one to add another.' } }
    const p = PHOTO(args.p_id, 'checking', { service_id: args.p_service, width: args.p_width, height: args.p_height, sort_order: GAL().length })
    DATA.business_photos.push(p)
    return { data: p, error: null }
  }
  if (name === 'gallery_set_service') { const p = find(args.p_photo); p.service_id = args.p_service; return { data: p, error: null } }
  if (name === 'gallery_order') { args.p_ids.forEach((id, i) => { const p = find(id); if (p) p.sort_order = i }); return { data: null, error: null } }
  if (name === 'gallery_ask_review') { const p = find(args.p_photo); Object.assign(p, { state: 'review', asked_review: true }); return { data: p, error: null } }
  if (name === 'gallery_report') { window.__reports = [...(window.__reports || []), args]; return { data: null, error: null } }
  if (name === 'admin_gallery') {
    const view = args.p_view || 'first'
    const pick = { first: (p) => p.state === 'review', reported: (p) => p.id === 'g1', stopped: (p) => p.state === 'stopped', removed: (p) => p.state === 'removed' }[view]
    const photos = DATA.business_photos.filter(pick).map((p) => ({ ...p, service_name: DATA.services.find((s) => s.id === p.service_id)?.service_name || null, check_safe: 'yes',
      check_text: p.state === 'stopped' ? 'Book now 0803 123 4567' : p.id === 'g6c' ? 'TRIMLINE Classic Hairstyle 384 33 737 trimlinemensalon Ajirah ave, Riffa' : 'TOLA BRAIDS',
      check_note: p.state === 'stopped' ? 'Contact rules: phone' : p.id === 'g6c' ? 'Shows a phone number and an Instagram handle.' : null,
      check_contact: p.state === 'stopped' || p.id === 'g6c', reports: p.id === 'g1' && view === 'reported' ? [{ reason: 'contact', at: new Date().toISOString() }] : [] }))
    return { data: { view, counts: { first: DATA.business_photos.filter((p) => p.state === 'review').length, reported: 1, stopped: 1, removed: 0 }, last_decision: { at: new Date().toISOString(), by: 'Joseey John' },
      groups: photos.length ? [{ business_id: 'b1', name: 'Femtos Barbearia', slug: 'femtos-barbearia', city: 'Lisbon', launched_at: '2026-09-25T10:00:00Z', trusted: true, oldest: new Date().toISOString(), photos }] : [] }, error: null }
  }
  if (name === 'admin_gallery_keep') return { data: null, error: null }
  return null
}
const galleryFn = (body) => {
  const p = DATA.business_photos.find((x) => x.id === body.photo_id)
  if (!p) return { data: null, error: { message: 'no', context: { status: 404, json: async () => ({ error: 'We could not find that photo' }) } } }
  if (body.action === 'check') { if (p.state === 'checking') Object.assign(p, { state: 'live', public_path: p.inbox_path }); return { data: { state: p.state }, error: null } }
  if (body.action === 'delete') { p.state = 'removed'; return { data: { removed: true }, error: null } }
  if (body.action === 'approve') { Object.assign(p, { state: 'live', public_path: p.inbox_path }); return { data: p, error: null } }
  if (body.action === 'remove') { Object.assign(p, { state: 'stopped', reason: body.reason, public_path: null }); return { data: { state: 'stopped' }, error: null } }
  return { data: null, error: null }
}

const checkoutFn = (body) => (body.action === 'start' && body.appointment_id
  ? { data: { url: `/?path=${encodeURIComponent('/pay/return')}&ref=${PAY_REF}&paystate=paid`, ref: PAY_REF, test: true }, error: null }
  : failed('Unknown action'))

export const supabase = {
  functions: { invoke: async (name, { body } = {}) => { calls.push(['fn', name, body]); if (name === 'checkout') return checkoutFn(body || {}); if (name === 'places') return placesFn(body || {}); if (name === 'trip') return tripFn(body || {}); if (name === 'call') return callFn(body || {}); if (name === 'understand') return understandFn(body || {}); if (name === 'verify') return { data: body?.action === 'start' ? { url: '#stripe-identity' } : MY_VER(), error: null }; if (name === 'gallery') return galleryFn(body || {}); if (name === 'chatfile') return chatFileFn(body || {}); return name === 'payouts' ? payouts(body || {}) : { data: null, error: null } } },
  from: builder,
  rpc: async (name, args) => { calls.push(['rpc', name, args]); if (window.__failRpc && (window.__failRpc === true || window.__failRpc === name)) { window.__failRpc = null; return { data: null, error: { code: 'P0001', message: window.__failMessage || 'That did not save. Try again.' } } } const galleried = galleryRpc(name, args || {}); if (galleried) return galleried; const ringing = ringRpc(name, args || {}); if (ringing) return ringing; const tripping = tripRpc(name, args); if (tripping) return tripping; const relying = relRpc(name, args); if (relying) return relying; const chatting = waRpc(name, args); if (chatting) return chatting; const booked = chatRpc(name, args); if (booked) return booked; const verifying = verRpc(name); if (verifying) return verifying; const supporting = supportRpc(name, args); if (supporting) return supporting; const blocking = blockRpc(name, args); if (blocking) return blocking; const matching = engineRpc(name, args); if (matching) return matching; const paying = payRpc(name, args); if (paying) return paying; if (name === 'slug_status') return { data: args.p_slug === 'taken-one' ? 'taken' : 'available', error: null }; if (name === 'business_insights') return { data: insights(args.p_days), error: null }; if (name === 'reminder_effect') return { data: reminderEffect(), error: null }; if (name === 'week_statement') return { data: weekStatement(args.p_weeks_back), error: null }; if (name === 'account_deletion_check') return { data: deletionCheck(), error: null }; if (name === 'delete_my_account') return { data: null, error: null }; if (adminRpc[name]) return { data: adminRpc[name](args || {}), error: null }; if (clientRpc[name]) return { data: clientRpc[name](args), error: null }; if (reviewRpc[name]) return { data: reviewRpc[name](args), error: null }; if (referralRpc[name]) return { data: referralRpc[name](args), error: null }; if (clientRpc2[name]) return { data: clientRpc2[name](args), error: null }; if (teamRpc[name]) { try { return { data: teamRpc[name](args), error: null } } catch (e) { return { data: null, error: { code: 'P0001', message: e.message } } } } return { data: null, error: null } },
  storage: { from: () => ({ uploadToSignedUrl: async (path) => { calls.push(['upload', path]); return { data: { path }, error: null } }, getPublicUrl: (path) => ({ data: { publicUrl: `/brand/loca-app-icon.svg?${path}` } }), upload: async (path) => { calls.push(['upload', path]); return { data: {}, error: null } }, remove: async (paths) => { calls.push(['remove', paths]); return { error: null } }, createSignedUrl: async (path) => ({ data: { signedUrl: `/brand/loca-app-icon.svg?${path}` }, error: null }), createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `/brand/loca-app-icon.svg?${path}` })), error: null }) }) },
  auth: {
    getSession: async () => ({ data: { session: null } }),
    getUser: async () => ({ data: { user: { id: 'u1', email: 'milesfarra@gmail.com' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async (opts) => { calls.push(['signOut', opts]); return { error: null } },
    signInWithPassword: async ({ password }) => { calls.push(['signIn']); return password === 'right-password' ? { data: {}, error: null } : { data: null, error: { message: 'Invalid login credentials' } } },
    updateUser: async (v) => { calls.push(['updateUser', v]); return { data: {}, error: null } },
  },
  channel: (name) => fakeChannel(name),
  removeChannel(c) { channels.delete(c) },
}
export default supabase
