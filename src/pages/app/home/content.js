// Every word on the home page. Short, plain strings, so the page can be translated later.

// WhatsApp booking is built and the number answers; flip to false only if it is ever paused.
export const WHATSAPP_LIVE = true

// "Set it up with us": a founder on WhatsApp sets the page up with the owner.
export const SETUP_NUMBER = '2348068007905'
export const setupLink = (cityName) => `https://wa.me/${SETUP_NUMBER}?text=${encodeURIComponent(`Hi, I want to set up my Locappoint booking page in ${cityName}.`)}`

// One sample day per city: the owner, a client, a service, and the times that drawing shows. A country
// shows its sample city's day (COUNTRIES in services/engine.js).
export const CITY_SAMPLE = {
    porto: { owner: 'Rui', client: 'Marta', regular: 'Tiago', trade: 'Barber', area: 'Bonfim', service: 'Cut and beard', ask: 'a cut and beard', price: 18 },
    lagos: { owner: 'Ada', client: 'Tolu', regular: 'Kemi', trade: 'Braider', area: 'Yaba', service: 'Knotless braids', ask: 'knotless braids', price: 25000 },
    lisbon: { owner: 'Ana', client: 'Sofia', regular: 'Inês', trade: 'Nail studio', area: 'Arroios', service: 'Gel manicure', ask: 'a gel manicure', price: 22 },
}

export const HERO = {
    eyebrow: 'For barbers, salons and studios in Portugal and Nigeria',
    lede: 'One link where clients pick a real free time and book while you work. No more answering messages mid-appointment, and reminders so they turn up.',
    promises: ['No monthly fee', 'No app for your clients', 'Free during the beta'],
}

// The morning the page is about: messages while you work, then nobody comes.
export const thread = (s) => [
    { who: 'client', time: '09:12', text: 'Hi, are you free today?' },
    { who: 'client', time: '10:47', text: `How much for ${s.ask}?` },
    { who: 'you', time: '11:30', text: 'Sorry, I was with a client. 15:30?' },
    { who: 'client', time: '11:58', text: 'Ok, see you then' },
]

export const PAINS = [
    { pain: 'Answering messages mid-appointment', fix: 'Clients pick a real free time from your link. Nobody waits for your reply.' },
    { pain: 'Calls you can\'t pick up', fix: 'Your page takes bookings while you work, and after you close.' },
    { pain: 'Clients who don\'t turn up', fix: 'Reminders go out the day before and two hours before, with a link to move the time.' },
]

export const STEPS = [
    { key: 'hours', title: 'Set your hours and services', text: 'Your week, your prices and how long each service takes. Breaks, closed days and the areas you travel to.' },
    { key: 'share', title: 'Share your link', text: 'Send it to the clients you already have and put it in your bio. It opens with your name, photo and prices.' },
    { key: 'booked', title: 'Bookings come in', text: 'You hear the moment someone books. They get reminders the day before and two hours before.' },
]

export const PLACES = [
    { key: 'link', title: 'Your link, where you already post', text: 'WhatsApp, Instagram and the QR poster on your wall. locappoint.com/your-name opens with your name, photo and prices.' },
    { key: 'google', title: 'On Google', text: 'Your page carries its hours, prices and reviews in a form Google reads, for people searching nearby.' },
    { key: 'whatsapp', title: 'Booking on WhatsApp', text: 'Clients book, move and cancel by message, and you hear about it on WhatsApp too.', live: WHATSAPP_LIVE },
    { key: 'browse', title: 'Locappoint in your country', text: 'Clients browse or say what they need, and we match your services and real free times.' },
]

// The two countries, each in its four worlds (doc 30).
export const COUNTRY_CARDS = [
    { code: 'pt', iso: 'PT', name: 'Portugal', line: 'Clients book while you are with someone, so no more missed calls. Reminders cut the no-shows, and there is no monthly fee for your team.', trades: 'Barbers, hair salons, nail and lash studios, physios' },
    { code: 'ng', iso: 'NG', name: 'Nigeria', line: 'Clients book on WhatsApp, where they already message you, and pay ahead so the slot is kept. Prices in naira, and travel time between home visits counted for you.', trades: 'Barbers, braiders, makeup artists, home cleaners' },
]

export const FORMATS = [
    { key: 'place', title: 'At your place', text: 'Your address and opening hours.' },
    { key: 'client', title: 'At the client\'s', text: 'The areas you go to; the address once you confirm.' },
    { key: 'online', title: 'Online', text: 'Your meeting link, sent once it is booked.' },
]

export const INCLUDED = [
    'Your booking page and unlimited bookings',
    'Reminders the day before and two hours before',
    'Clients, team, Insights and the Android app',
]

export const QUESTIONS = [
    { q: 'My clients just message me.', a: 'Keep the chat. Reply with your link, or let them book on WhatsApp by message.' },
    { q: 'Will my clients need an app?', a: 'No. They book on your page without an account. The app is for you.' },
    { q: 'I already use another booking app.', a: 'Tap Set it up with us and we move your services, hours and prices across with you on WhatsApp.' },
]

// home2: the front page speaks to both sides of a booking (doc 43). The owner story above lives on
// /for-business; the front page sends each side to its own page.

export const FRONT = {
    lede: 'Clients find a real free time near them and book it in a minute, with no account. Businesses fill their day without answering a single message.',
    ask: 'What do you need?',
    hint: 'Haircut, nails, braids, a massage',
    find: 'Find a time',
    owner: 'Run a business?',
    ownerLink: 'See what LocAppoint does for you',
}

// The board of free times in the hero: a sample of how a search reads, in the country's money. One
// row is the booking the ticket below it keeps.
export const BOARD = {
    porto: [['14:45', 'Skin fade', 'Cedofeita', 15], ['15:30', 'Cut and beard', 'Bonfim', 18, 'booked'], ['16:15', 'Gel manicure', 'Boavista', 22], ['17:00', 'Sports massage', 'Foz', 40], ['18:30', 'Lash lift', 'Baixa', 35]],
    lisbon: [['14:45', 'Brow shape', 'Graça', 12], ['15:30', 'Gel manicure', 'Arroios', 22, 'booked'], ['16:00', 'Cut and blow dry', 'Chiado', 30], ['17:15', 'Physio session', 'Alvalade', 45], ['18:30', 'Beard trim', 'Alfama', 10]],
    lagos: [['14:45', 'Low cut', 'Surulere', 5000], ['15:30', 'Knotless braids', 'Yaba', 25000, 'booked'], ['16:00', 'Gele tying', 'Ikeja', 8000], ['17:00', 'Pedicure', 'Lekki', 12000], ['18:30', 'Full glam makeup', 'Victoria Island', 30000]],
}

// One booking, both sides of it: what each side gets, and the page that tells them more.
export const SIDES = {
    client: {
        title: 'Booking a time',
        lines: [
            'Real free times you can tap, not "message us to check".',
            'Book in a minute, with no account and no app.',
            'Reminders the day before and two hours before.',
            'Change or cancel from the link in your email.',
            'Or book by WhatsApp message, if that is where you live.',
        ],
        cta: 'Explore free times',
        to: '/explore',
    },
    business: {
        title: 'Taking bookings',
        lines: [
            'No cut of your new clients and no monthly fee.',
            'Your own page and link, found on Google.',
            'Reminders that cut the no-shows.',
            'Your clients stay yours. We never show them a rival.',
            'Your whole day on one ring, in the app.',
        ],
        cta: 'LocAppoint for business',
        to: '/for-business',
    },
}

// What marketplaces take from a new client's first visit, against ours. Only published rates appear
// (doc 43): Fresha 20%, Booksy Boost 30%. No names on the front page.
export const ZERO = {
    rates: ['20%', '30%'],
    title: 'On new clients.',
    text: 'Booking marketplaces take 20 to 30% of a new client\'s first visit. Here a new client costs a business the same as a regular: nothing during the beta, and later only a small fee on bookings clients pay online.',
    link: 'Work out what commission costs you',
}

// The commission sum on For business and Pricing (Vincent, 26 November 2026: name them). Each rate is
// the company's own published one, with where it says so; Treatwell does not publish its rate, so it
// is named without a number. Recheck every quarter and move CHECKED with it.
export const COMMISSION_CHECKED = 'November 2026'
export const COMMISSION = [
    { key: 'fresha', name: 'Fresha', rate: 0.2, what: '20% of a marketplace client\'s first visit, minimum fee applies', source: 'https://www.fresha.com/pricing' },
    { key: 'booksy', name: 'Booksy', rate: 0.3, what: '30% of a Boost client\'s first visit, minimum and cap apply', source: 'https://biz.booksy.com/en-us/pricing' },
    { key: 'treatwell', name: 'Treatwell', rate: null, what: 'A commission on every new client, at a rate set in each contract and not published', source: 'https://www.treatwell.es/partners/por-que-treatwell-pro/aumenta-tu-visibilidad-online' },
]

export const DOORS = {
    client: { title: 'Looking for a time?', text: 'Search what you need near you and book the time that suits you.', cta: 'Explore free times', chat: 'Book on WhatsApp' },
    business: { title: 'Taking bookings?', text: 'Set your page up today and send the link to the clients you already have.' },
}

// The front page's four ways in, in words for both sides (the owner's page keeps PLACES).
export const WAYS = [
    { key: 'link', title: 'A business\'s own link', text: 'In its WhatsApp status, Instagram bio and the QR poster on the wall. It opens on the page, with prices and free times.' },
    { key: 'google', title: 'On Google', text: 'Every page carries its hours, prices and reviews in a form Google reads, for people searching nearby.' },
    { key: 'whatsapp', title: 'On WhatsApp', text: 'Clients book, move and cancel by message, and the business hears about it there too.' },
    { key: 'browse', title: 'Here, on LocAppoint', text: 'Clients say what they need and see the real free times near them, across the country.' },
]

// home4: everything a business gets, by what it does for them. Each feature has its own drawing
// (FeatureArt.jsx, same key). Every line is true of what is built; check before adding one.
export const FEATURES = [
    {
        key: 'found',
        title: 'Get found',
        lede: 'A page clients trust before they ever meet you.',
        items: [
            { key: 'gallery', title: 'Your work, in a gallery', text: 'Photos of what you do, on your page, so clients see the quality before they book.' },
            { key: 'reviews', title: 'Reviews after every visit', text: 'Clients are asked after their visit. Stars show on your page and in search, and you can answer.' },
            { key: 'badges', title: 'Verified and Reliable', text: 'A gold Verified badge once we check who you are, and a Reliable badge for keeping your bookings.' },
            { key: 'poster', title: 'A QR poster for the wall', text: 'Print it, stick it up, and walk-ins book the next time from their phone.' },
        ],
    },
    {
        key: 'booked',
        title: 'Get booked',
        lede: 'Every way a client can book, without a message from you.',
        items: [
            { key: 'search', title: 'Found by what they ask', text: 'Clients type "braids on Saturday near Yaba" and see your real free times.' },
            { key: 'chat', title: 'Chat inside the booking', text: 'Clients message you about their booking, and nobody hands out a personal number.' },
            { key: 'calls', title: 'Calls and online sessions', text: 'Call a client from the booking, or hold online sessions in a LocAppoint room, video or audio.' },
            { key: 'travel', title: 'Visits at the client\'s place', text: 'Set the areas you go to and your travel fee. Free times leave room to get there.' },
            { key: 'pay', title: 'Paid ahead in Nigeria', text: 'Clients pay when they book, with the cancellation rule shown first, so the slot is kept.' },
            { key: 'extras', title: 'Extras on any service', text: 'A beard trim, a wash, longer time: clients add them, and it stays one booking.' },
        ],
    },
    {
        key: 'day',
        title: 'Run your day',
        lede: 'Your whole day in one look, on the phone in your pocket.',
        items: [
            { key: 'ring', title: 'Your day on one ring', text: 'Today shows how full the day is at a glance, and who is next.' },
            { key: 'calendar', title: 'Week and month', text: 'Every booking on a calendar. Move one to another free time in two taps.' },
            { key: 'team', title: 'Your team', text: 'Each person with their own hours and services, and their own login.' },
            { key: 'app', title: 'The app, with alerts', text: 'New bookings, moves and cancellations reach your phone the moment they happen. Android now, iPhone next.' },
        ],
    },
    {
        key: 'keep',
        title: 'Keep your clients',
        lede: 'Fewer no-shows, more regulars, and the money to prove it.',
        items: [
            { key: 'reminders', title: 'Reminders and invites', text: 'The day before and two hours before, with a calendar invite and a link to move the time.' },
            { key: 'clients', title: 'Know your clients', text: 'Who keeps their bookings, who comes back, and who is due back for their next visit.' },
            { key: 'rebook', title: 'Book again in one tap', text: 'Clients book the same again from their last visit, extras included.' },
            { key: 'insights', title: 'Insights in money', text: 'What no-shows cost you, what reminders saved, and what the week made.' },
            { key: 'invite', title: 'Invite other owners', text: 'Earn points for every business you bring, step by step as they grow.' },
        ],
    },
]

// The front page's word to clients: what they can check and do before and after they book.
export const BEFORE = {
    title: 'Before you book, see for yourself',
    lede: 'Every business page shows its work, its reviews and its badges. After you book, you can talk to them without sharing your number.',
    items: [
        { key: 'gallery', title: 'See the work', text: 'Photos of what they do.' },
        { key: 'reviews', title: 'Read real reviews', text: 'From clients after their visit.' },
        { key: 'badges', title: 'Check the badges', text: 'Verified and Reliable.' },
        { key: 'chat', title: 'Talk inside the booking', text: 'Chat or call, numbers kept private.' },
    ],
}
