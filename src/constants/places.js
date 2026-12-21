// city1 (doc 43): a page for each city, and for each trade in it, published only once three or more
// live businesses take bookings there, so we never put a thin page in front of Google. The words are
// written for each city and trade, never a template (doc 26). Pure: the app and the SEO server share it.

export const MIN_LIVE = 3

// Portugal first (doc 43). market is businesses.market, set by the database from country and city.
export const CITY_PAGES = [
    {
        market: 'porto',
        path: '/porto',
        name: 'Porto',
        country: 'PT',
        world: 'azulejo',
        title: 'Book appointments in Porto',
        accent: 'Free times today.',
        seoTitle: 'Book barbers, salons and more in Porto',
        description: 'Barbers, hair salons, nails and more in Porto, Matosinhos and Gaia. See prices and free times, and book online with no account.',
        lede: 'Barbers, hair salons, nails and more across Porto, from Baixa and Boavista to Matosinhos and Vila Nova de Gaia. Every time you see is free to book.',
        areas: ['Baixa', 'Bonfim', 'Boavista', 'Cedofeita', 'Matosinhos', 'Vila Nova de Gaia'],
        faq: [
            ['Do I need an account to book in Porto?', 'No. Your name and email are enough. The confirmation email has a link to move or cancel, and reminders arrive the day before and two hours before.'],
            ['How do I pay?', 'By card when you book, where the business asks for it, or at the visit. The booking says which before you confirm.'],
            ['Are Matosinhos, Maia and Gaia here too?', 'Yes. Businesses across Greater Porto are on this page, including Matosinhos, Maia, Gondomar, Valongo and Vila Nova de Gaia.'],
        ],
        owner: 'Run a business in Porto? Clients book a free time from your link while you work, and the reminders go out on their own.',
        categories: {
            barbershop: {
                path: 'barbers',
                title: 'Barbers in Porto',
                seoTitle: 'Barbers in Porto you can book today',
                description: 'Book a barbershop in Porto for a cut, a fade or a beard trim. Prices and free times first, in Baixa, Cedofeita, Boavista and Gaia.',
                lede: 'Book a cut, a fade or a beard trim at a barbershop in Porto, with the price and the free times shown first, from Cedofeita and Boavista to across the river in Gaia.',
                points: [
                    'Each barber lists their own services and prices. What you see is what you book.',
                    'Pay by card when you book, or at the visit, as each shop chooses.',
                    'Book the same barber again from your confirmation email in one tap.',
                ],
                owner: 'Barbershop in Porto? The calls you miss while you cut become bookings: clients pick a free time from your link.',
                read: [],
            },
            hair_salon: {
                path: 'hair-salons',
                title: 'Hair salons in Porto',
                seoTitle: 'Hair salons in Porto: prices and free times',
                description: 'Book a hair salon in Porto for a cut, colour or blow-dry. See how long each service takes and the free times, and book with no account.',
                lede: 'Book a cut, a colour or a blow-dry at a hair salon in Porto, and see how long each service takes before you pick a time.',
                points: [
                    'Colour and highlights take two hours or more. The free times shown are the ones that fit the service you pick.',
                    'Add a note for the salon about your hair when you book, so they plan the time.',
                    'Change or cancel from the link in your email, up to the time the salon allows.',
                ],
                owner: 'Salon in Porto? Clients book in the evening when you are closed, and long colour sessions can be paid ahead.',
                read: [],
            },
            nails: {
                path: 'nails',
                title: 'Nails in Porto',
                seoTitle: 'Nail salons in Porto you can book today',
                description: 'Book a manicure, pedicure or gel nails in Porto, Matosinhos or Gaia. Prices and free times first, and no account needed.',
                lede: 'Book a manicure, a pedicure or gel nails in Porto, Matosinhos or Gaia, with each studio\'s prices shown before you choose.',
                points: [
                    'A gel set takes longer than a plain manicure. Each service shows its length.',
                    'Add nail art or a removal as an extra where the studio offers it.',
                    'Some technicians come to you. A travel fee shows on its own line before you book.',
                ],
                owner: 'Nail technician in Porto? List your sets and extras with prices, and fill the gaps between appointments.',
                read: [],
            },
            lashes_brows: {
                path: 'lashes-and-brows',
                title: 'Lashes and brows in Porto',
                seoTitle: 'Lash and brow studios in Porto',
                description: 'Book lash extensions, a lash lift or brow shaping in Porto. See how long each takes and the free times, and book online.',
                lede: 'Book lash extensions, a lash lift, brow shaping or a tint in Porto, and see how long each one takes before you book.',
                points: [
                    'A full set of extensions takes longer than a refill. Pick the one you need, and the free times follow it.',
                    'Come without eye make-up unless the studio tells you otherwise.',
                    'Book your refill before you leave, so your usual time stays free.',
                ],
                owner: 'Lash or brow artist in Porto? Refills are your regulars: let them book the next one before they leave.',
                read: [],
            },
            massage: {
                path: 'massage',
                title: 'Massage in Porto',
                seoTitle: 'Massage in Porto: book a free time',
                description: 'Book a relaxing, deep tissue or sports massage in Porto. See prices and free times, and book with no account.',
                lede: 'Book a relaxing, deep tissue or sports massage in Porto, at a studio or where the therapist comes to you.',
                points: [
                    'Each therapist lists the length of every massage, from 30 minutes to an hour and a half.',
                    'Say in the note if there is anything the therapist should know before you arrive.',
                    'Cancel or move from your email link, up to the time the business allows.',
                ],
                owner: 'Massage therapist in Porto? Clients book while you are with someone, and reminders cut the missed sessions.',
                read: [],
            },
        },
    },
    {
        market: 'lisbon',
        path: '/lisbon',
        name: 'Lisbon',
        country: 'PT',
        world: 'calcada',
        title: 'Book appointments in Lisbon',
        accent: 'Free times today.',
        seoTitle: 'Book barbers, salons and more in Lisbon',
        description: 'Barbers, hair salons, braids, nails and massage in Lisbon, Oeiras, Cascais and Almada. See prices and free times, and book online.',
        lede: 'Barbers, hair salons, braids, nails and massage across Lisbon, from Arroios and Campo de Ourique to Oeiras, Cascais and Almada. Every time you see is free to book.',
        areas: ['Arroios', 'Baixa', 'Príncipe Real', 'Campo de Ourique', 'Avenidas Novas', 'Alcântara'],
        faq: [
            ['Can I book in Lisbon without an account?', 'Yes. Type your name and email and confirm. You get the booking by email, with a link to change it, and a reminder before you go.'],
            ['Can I pay online?', 'Where the business takes payment when you book, you pay by card. Otherwise you pay at the visit, and the booking says so.'],
            ['Does this cover Oeiras, Cascais and Almada?', 'Yes. Businesses across Greater Lisbon are on this page, including Amadora, Odivelas, Oeiras, Cascais, Sintra, Almada and Seixal.'],
        ],
        owner: 'Run a business in Lisbon? No cut of your new clients, and a booking page in English for the visitors who find you.',
        categories: {
            barbershop: {
                path: 'barbers',
                title: 'Barbers in Lisbon',
                seoTitle: 'Barbers in Lisbon you can book today',
                description: 'Book a barbershop in Lisbon for a cut, fade or beard trim, from Arroios to Alcântara. Prices and free times first, no account.',
                lede: 'Book a cut, a fade or a beard trim at a barbershop in Lisbon, from Arroios and Anjos to Alcântara, with the price and the free times shown first.',
                points: [
                    'Booking pages are in English, so you can book from your phone without calling.',
                    'Times show in Lisbon time, and on your own clock if you are booking from abroad.',
                    'A reminder comes the day before and two hours before, with the address.',
                ],
                owner: 'Barbershop in Lisbon? Visitors find you, book a free time and get reminded, and you keep every euro of the new client.',
                read: [],
            },
            hair_salon: {
                path: 'hair-salons',
                title: 'Hair salons in Lisbon',
                seoTitle: 'Hair salons in Lisbon: prices and free times',
                description: 'Book a hair salon in Lisbon for a cut, colour or styling. See the price and how long it takes, then book a free time online.',
                lede: 'Book a cut, a colour or styling at a hair salon in Lisbon, and see the price and how long it takes before you choose a time.',
                points: [
                    'Long services such as colour show their full length, so the time you book is the time you need.',
                    'Leave a note for the salon about your hair or the look you want.',
                    'Move or cancel from your email, up to the time the salon allows.',
                ],
                owner: 'Salon in Lisbon? Clients book the long appointments online, and you choose whether they pay ahead.',
                read: [],
            },
            braids: {
                path: 'braids',
                title: 'Braids and natural hair in Lisbon',
                seoTitle: 'Braids and natural hair in Lisbon',
                description: 'Book box braids, knotless braids, cornrows and twists in Lisbon and Amadora. See the price and session length, and book a free time.',
                lede: 'Book box braids, knotless braids, cornrows or twists in Lisbon, Amadora and around, with the price and the length of the session shown before you book.',
                points: [
                    'Braids can take four hours or more. The time shown is how long the stylist books for you.',
                    'Say in the note whether you bring your own hair or need the stylist to buy it.',
                    'Some stylists ask for payment ahead on long styles. The booking says it before you confirm.',
                ],
                owner: 'Braiding in Lisbon? Long sessions are paid ahead if you choose, and the reminder goes out before every one.',
                read: [],
            },
            nails: {
                path: 'nails',
                title: 'Nails in Lisbon',
                seoTitle: 'Nail salons in Lisbon you can book today',
                description: 'Book a manicure, pedicure or gel nails in Lisbon. See prices and free times at each studio, and book online with no account.',
                lede: 'Book a manicure, a pedicure, gel or nail art in Lisbon, with each studio\'s prices and free times on one page.',
                points: [
                    'Each service shows its length, so a full gel set and a tidy-up are each booked for the right time.',
                    'Extras such as nail art or removal are added when you book, with their price.',
                    'Your booking, the address and the reminders come by email, in English.',
                ],
                owner: 'Nail technician in Lisbon? Put your sets and extras on one link, and clients book the gaps in your day.',
                read: [],
            },
            massage: {
                path: 'massage',
                title: 'Massage in Lisbon',
                seoTitle: 'Massage in Lisbon: book a free time',
                description: 'Book a relaxing, deep tissue or sports massage in Lisbon, Oeiras or Cascais. Prices and free times first, and book online.',
                lede: 'Book a relaxing, deep tissue or sports massage in Lisbon, Oeiras or Cascais, at a studio or where the therapist comes to you.',
                points: [
                    'Every massage shows its length and price before you pick a time.',
                    'For a visit to your home or hotel, the travel fee shows on its own line.',
                    'Leave a note for the therapist if there is anything they should know.',
                ],
                owner: 'Massage therapist in Lisbon? Hotel guests and locals book the same link, and the reminders go out on their own.',
                read: [],
            },
        },
    },
    {
        market: 'lagos',
        path: '/lagos',
        name: 'Lagos',
        country: 'NG',
        world: 'adire',
        title: 'Book appointments in Lagos',
        accent: 'Free times today.',
        seoTitle: 'Book barbers, salons and braids in Lagos',
        description: 'Barbers, hair salons, braids, nails and lashes in Lagos, Mainland and Island. See prices in naira and free times, and book online.',
        lede: 'Barbers, hair salons, braids, nails and lashes across Lagos, on the Mainland and the Island, from Ikeja and Yaba to Lekki and Victoria Island. Prices in naira, and every time you see is free to book.',
        areas: ['Ikeja', 'Yaba', 'Surulere', 'Lekki', 'Victoria Island', 'Ikoyi'],
        faq: [
            ['Do I need an account to book in Lagos?', 'No. Your name and email are enough, and you can get the booking on WhatsApp too. An account keeps your bookings together and makes booking again one tap.'],
            ['Can I pay ahead by transfer?', 'Yes, where the business takes payment when you book: by bank transfer or card through Paystack. The booking confirms when the money lands, so nobody waits on a screenshot.'],
            ['What if traffic holds me up?', 'Write to the business in the booking\'s chat. Each business sets how late you can move or cancel yourself, and the booking tells you.'],
        ],
        owner: 'Run a business in Lagos? Clients book a free time from your link instead of a DM, and pay ahead by transfer when you ask for it.',
        categories: {
            barbershop: {
                path: 'barbers',
                title: 'Barbers in Lagos',
                seoTitle: 'Barbers in Lagos you can book today',
                description: 'Book a barbershop in Lagos, from Ikeja and Yaba to Lekki and VI. See the price of a cut or fade in naira and the free times first.',
                lede: 'Book a cut at a barbershop in Lagos at a time that is free, from Ikeja and Yaba to Lekki and Victoria Island. Each shop lists its prices, so you know what a fade or a beard line-up costs before you go.',
                points: [
                    'Prices follow the area: a regular cut costs about ₦1,000 to ₦2,500 at a neighbourhood shop, and from ₦7,000 on the Island.',
                    'Saturday mornings fill first. A booked time means no queue.',
                    'Many barbers also come to you. The travel fee shows on its own line before you book.',
                ],
                owner: 'Run a barbershop in Lagos? Put your prices and free times on one link for your bio and Status, and let the reminders go out on their own.',
                read: ['haircut-price-lagos', 'start-barbershop-nigeria'],
            },
            hair_salon: {
                path: 'hair-salons',
                title: 'Hair salons in Lagos',
                seoTitle: 'Hair salons in Lagos: prices and free times',
                description: 'Book a hair salon in Lagos for a wash and set, relaxer, silk press or colour. See the price in naira and the free times, and book.',
                lede: 'Book a hair salon in Lagos for a wash and set, a relaxer, a silk press or a colour, and see the price in naira and the free times before you go.',
                points: [
                    'Long services take most of a morning, so the earliest times go first.',
                    'Where a salon asks for money ahead, you pay by transfer or card and the booking confirms when it lands.',
                    'Tell the salon about your hair in the booking note, so they plan the time.',
                ],
                owner: 'Run a salon in Lagos? Clients book a real free time without a DM, and pay ahead on the long services.',
                read: ['stop-no-shows-salon-barbershop-nigeria'],
            },
            braids: {
                path: 'braids',
                title: 'Braids in Lagos',
                seoTitle: 'Braids and natural hair in Lagos',
                description: 'Book knotless braids, cornrows and twists in Lagos. See the price in naira, how long the session takes and the free times first.',
                lede: 'Book knotless braids, cornrows, twists and other natural hair styles in Lagos, with the price, the length of the session and the free times shown before you book.',
                points: [
                    'Braids can take four hours or more. The time shown is how long the stylist books for you.',
                    'Most stylists ask for a deposit on braids, often half the price, and take it off the final bill.',
                    'Say in the note whether you bring your own hair or need the stylist to buy it.',
                ],
                owner: 'Braiding in Lagos? Take the deposit by transfer through Paystack, so the long sessions are paid for before the day.',
                read: ['stop-no-shows-salon-barbershop-nigeria'],
            },
            nails: {
                path: 'nails',
                title: 'Nails in Lagos',
                seoTitle: 'Nail technicians in Lagos you can book',
                description: 'Book a manicure, pedicure, gel or nail art in Lagos, at a studio or at home. See prices in naira and the free times first.',
                lede: 'Book a manicure, a pedicure, gel or nail art in Lagos, at a studio or at home, with the prices in naira shown first.',
                points: [
                    'Gel and acrylic sets take longer than a plain manicure. Each service shows its length.',
                    'Some technicians come to your home or office. The travel fee shows on its own line before you book.',
                    'Add nail art as an extra where the studio offers it.',
                ],
                owner: 'Nail technician in Lagos? List your sets and extras with prices, and let clients book the free times between appointments.',
                read: ['stop-no-shows-salon-barbershop-nigeria'],
            },
            lashes_brows: {
                path: 'lashes-and-brows',
                title: 'Lashes and brows in Lagos',
                seoTitle: 'Lash and brow studios in Lagos',
                description: 'Book lash extensions, a lash lift, brow shaping or tint in Lagos. See the price in naira and how long it takes, and book a free time.',
                lede: 'Book lash extensions, a lash lift, brow shaping or a tint in Lagos, and see the price in naira and how long each one takes.',
                points: [
                    'A full set of extensions takes longer than a refill. Pick the one you need, and the free times follow it.',
                    'Come without mascara or eye make-up unless the studio tells you otherwise.',
                    'Book your refill before you leave, so your usual time stays free.',
                ],
                owner: 'Lash and brow artist in Lagos? Refills are your regulars: let them book the next one before they leave, and remind them twice.',
                read: ['stop-no-shows-salon-barbershop-nigeria'],
            },
        },
    },
]

export const cityByMarket = (market) => CITY_PAGES.find((c) => c.market === market) || null
export const cityByPath = (path) => CITY_PAGES.find((c) => c.path === path) || null

// "/lagos/barbers" to the city and the trade, or null.
export const placePage = (path) => {
    const clean = String(path || '').replace(/\/+$/, '').toLowerCase()
    const [, first, second, extra] = clean.split('/')
    const city = CITY_PAGES.find((c) => c.path === `/${first}`)
    if (!city || extra !== undefined) return null
    if (!second) return { city, category: null, key: null, path: city.path }
    const entry = Object.entries(city.categories).find(([, v]) => v.path === second)
    return entry ? { city, category: entry[1], key: entry[0], path: `${city.path}/${second}` } : { city, category: null, key: null, path: clean, unknown: true }
}

export const categoryPath = (city, key) => (city.categories[key] ? `${city.path}/${city.categories[key].path}` : null)

// A business counts when it is not a demo and has at least one service someone can book on its own.
// The caller passes only active businesses that are not the Play reviewer's.
export const isListed = (b) => Boolean(b) && !b.is_demo && !b.is_review && Boolean(b.bookable)

// Which pages are published, with the businesses on each. Rows are businesses with id, slug,
// business_name, category, market, neighbourhood, city, is_demo and bookable.
export const placeIndex = (rows = []) => {
    const listed = rows.filter(isListed)
    const out = {}
    for (const city of CITY_PAGES) {
        const here = listed.filter((b) => b.market === city.market)
        const cats = {}
        for (const [key, cat] of Object.entries(city.categories)) {
            const list = here.filter((b) => b.category === key)
            cats[key] = { path: `${city.path}/${cat.path}`, count: list.length, published: list.length >= MIN_LIVE, businesses: list }
        }
        out[city.market] = { path: city.path, count: here.length, published: here.length >= MIN_LIVE, businesses: here, categories: cats }
    }
    return out
}

// Every published page, for the sitemap.
export const publishedPaths = (index) => Object.values(index).flatMap((c) => (c.published
    ? [c.path, ...Object.values(c.categories).filter((x) => x.published).map((x) => x.path)]
    : []))

// Where a business sits: its city page and its trade page, when each is published.
export const placeOf = (index, business = {}) => {
    const city = cityByMarket(business.market)
    const at = city && index[city.market]
    if (!at || !at.published) return null
    const cat = at.categories[business.category]
    return {
        city: { name: city.name, path: city.path },
        category: cat && cat.published ? { name: city.categories[business.category].title, path: cat.path } : null,
        others: (cat && cat.published ? cat.businesses : []).filter((b) => b.slug !== business.slug).slice(0, 4).map((b) => ({ name: b.business_name, path: `/${b.slug}` })),
    }
}
