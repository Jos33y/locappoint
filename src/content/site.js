// content1: who writes the blog and how the blog describes itself. Read by the pages, the build
// step (scripts/content-html.mjs) and llms.txt, so the words are the same everywhere.

export const AUTHOR = {
    name: 'Vincent Onu',
    role: 'Cofounder, LocAppoint',
    bio: 'Vincent Onu is a cofounder of LocAppoint, the booking platform for local businesses in Portugal and Nigeria, and CEO of FlowleXx Group in Nigeria.',
}

export const BLOG = {
    path: '/blog',
    title: 'The LocAppoint blog',
    seoTitle: 'Blog for salons, barbers and service businesses | LocAppoint',
    description: 'Prices, no-shows, booking apps and getting clients, for salons, barbers and service businesses in Portugal and Nigeria. Sourced and dated.',
    lede: 'For people who run a salon, a barbershop or any business clients book. Prices in naira, sums you can check, and every figure dated and sourced.',
}

// content2: the guides, step by step, for businesses and for clients.
export const GUIDES_HOME = {
    path: '/guides',
    title: 'Guides',
    seoTitle: 'Guides: how to use LocAppoint, step by step',
    description: 'Step-by-step guides to LocAppoint: set up a booking page, services, hours, payments and notifications, and book, move, pay and join a call as a client.',
    lede: 'Every guide is a few minutes, step by step, with the names of the buttons as they appear in the app.',
    groups: [
        { audience: 'business', title: 'For businesses', lede: 'Set up your page, take bookings and get paid.' },
        { audience: 'client', title: 'For clients', lede: 'Book, change, pay and get help.' },
    ],
}

export const ORIGIN = 'https://locappoint.com'
export const postPath = (slug) => `/blog/${slug}`
