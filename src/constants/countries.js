// africa1: the countries a business can join from, and the money and clock each one uses.
// Portugal and Nigeria have the full place lists (district or state, then town) and online payment.
// Twenty major African countries join with the country alone: prices in their own currency, paid at
// the visit, reached through the business's own link until a country joins the header switch and search.
// Zimbabwe prices in US dollars: most prices, wages and contracts there are in dollars beside the ZiG.

export const FULL_COUNTRIES = ['PT', 'NG']

export const COUNTRY_INFO = {
    PT: { name: 'Portugal', currency: 'EUR', money: 'euros', timeZone: 'Europe/Lisbon' },
    NG: { name: 'Nigeria', currency: 'NGN', money: 'naira', timeZone: 'Africa/Lagos' },
    AO: { name: 'Angola', currency: 'AOA', money: 'kwanzas', timeZone: 'Africa/Luanda' },
    CM: { name: 'Cameroon', currency: 'XAF', money: 'CFA francs', timeZone: 'Africa/Douala' },
    CV: { name: 'Cape Verde', currency: 'CVE', money: 'escudos', timeZone: 'Atlantic/Cape_Verde' },
    CI: { name: "Côte d'Ivoire", currency: 'XOF', money: 'CFA francs', timeZone: 'Africa/Abidjan' },
    CD: { name: 'DR Congo', currency: 'CDF', money: 'Congolese francs', timeZone: 'Africa/Kinshasa' },
    DZ: { name: 'Algeria', currency: 'DZD', money: 'dinars', timeZone: 'Africa/Algiers' },
    EG: { name: 'Egypt', currency: 'EGP', money: 'Egyptian pounds', timeZone: 'Africa/Cairo' },
    ET: { name: 'Ethiopia', currency: 'ETB', money: 'birr', timeZone: 'Africa/Addis_Ababa' },
    GH: { name: 'Ghana', currency: 'GHS', money: 'cedis', timeZone: 'Africa/Accra' },
    KE: { name: 'Kenya', currency: 'KES', money: 'shillings', timeZone: 'Africa/Nairobi' },
    MA: { name: 'Morocco', currency: 'MAD', money: 'dirhams', timeZone: 'Africa/Casablanca' },
    MZ: { name: 'Mozambique', currency: 'MZN', money: 'meticais', timeZone: 'Africa/Maputo' },
    RW: { name: 'Rwanda', currency: 'RWF', money: 'Rwandan francs', timeZone: 'Africa/Kigali' },
    SN: { name: 'Senegal', currency: 'XOF', money: 'CFA francs', timeZone: 'Africa/Dakar' },
    TN: { name: 'Tunisia', currency: 'TND', money: 'dinars', timeZone: 'Africa/Tunis' },
    TZ: { name: 'Tanzania', currency: 'TZS', money: 'shillings', timeZone: 'Africa/Dar_es_Salaam' },
    UG: { name: 'Uganda', currency: 'UGX', money: 'shillings', timeZone: 'Africa/Kampala' },
    ZA: { name: 'South Africa', currency: 'ZAR', money: 'rand', timeZone: 'Africa/Johannesburg' },
    ZM: { name: 'Zambia', currency: 'ZMW', money: 'kwacha', timeZone: 'Africa/Lusaka' },
    ZW: { name: 'Zimbabwe', currency: 'USD', money: 'US dollars', timeZone: 'Africa/Harare' },
}

export const AFRICA = Object.keys(COUNTRY_INFO).filter((c) => !FULL_COUNTRIES.includes(c))
    .sort((a, b) => COUNTRY_INFO[a].name.localeCompare(COUNTRY_INFO[b].name))

// The country list to join from: Portugal and Nigeria first, in view without scrolling, then the rest.
export const JOIN_COUNTRY_OPTIONS = [
    ...FULL_COUNTRIES.map((c) => ({ value: c, label: COUNTRY_INFO[c].name })),
    ...AFRICA.map((c) => ({ value: c, label: COUNTRY_INFO[c].name, group: 'Africa' })),
]

export const isFullCountry = (country) => FULL_COUNTRIES.includes(country)
// One of the twenty: the country alone says where the business is. A business saved elsewhere before
// africa1 keeps its typed town.
export const countryAlone = (country) => Boolean(COUNTRY_INFO[country]) && !isFullCountry(country)
export const countryLabel = (country) => COUNTRY_INFO[country]?.name || country || ''
export const currencyOf = (country, fallback = null) => COUNTRY_INFO[country]?.currency || fallback || 'EUR'
// The money in words, as owners say it: "in cedis", "in US dollars".
export const moneyWords = (country) => COUNTRY_INFO[country]?.money || 'their own currency'
export const timeZoneOf = (country) => COUNTRY_INFO[country]?.timeZone || null

// The most a visit can add for travel, in each currency: about 500 euros, in round local numbers.
export const TRAVEL_MAX = {
    EUR: 500, NGN: 200000, USD: 500, AOA: 500000, XAF: 350000, XOF: 350000, CVE: 55000, CDF: 1500000, DZD: 75000,
    EGP: 25000, ETB: 80000, GHS: 6000, KES: 70000, MAD: 5500, MZN: 35000, RWF: 750000, TND: 1700, TZS: 1500000,
    UGX: 2000000, ZAR: 10000, ZMW: 13000,
}

// A price an owner there would recognise, for the empty price field: about a haircut.
export const PRICE_EXAMPLE = {
    EUR: 15, NGN: 5000, USD: 10, AOA: 5000, XAF: 3000, XOF: 3000, CVE: 1000, CDF: 20000, DZD: 1000, EGP: 300,
    ETB: 500, GHS: 100, KES: 800, MAD: 80, MZN: 500, RWF: 5000, TND: 25, TZS: 15000, UGX: 20000, ZAR: 150, ZMW: 150,
}

// How money reads: euros and naira as before, every other currency by the sign people there write.
// Intl has no short sign for some (it prints KES 1,500); these are the ones on price lists there.
export const LOCAL_SIGN = { KES: 'KSh', TZS: 'TSh', UGX: 'USh', ETB: 'Br', MZN: 'MT', CDF: 'FC', DZD: 'DA', TND: 'DT', MAD: 'DH' }
export const moneyLocale = (currency) => (currency === 'NGN' ? 'en-NG' : currency === 'EUR' ? 'en-IE' : 'en')
export const moneyFormat = (currency, options = {}) => {
    const intl = new Intl.NumberFormat(moneyLocale(currency), {
        style: 'currency',
        currency: currency || 'EUR',
        currencyDisplay: 'narrowSymbol',
        ...options,
    })
    const sign = LOCAL_SIGN[currency]
    if (!sign) return intl
    const parts = (n) => intl.formatToParts(n).map((p) => (p.type === 'currency' ? { ...p, value: sign } : p))
    return {
        format: (n) => parts(n).map((p) => p.value).join(''),
        formatToParts: parts,
        resolvedOptions: () => intl.resolvedOptions(),
    }
}

// The sign a price field shows in front of the number.
export const moneySign = (currency) => {
    try {
        return moneyFormat(currency).formatToParts(0).find((p) => p.type === 'currency')?.value || currency
    } catch {
        return currency
    }
}
