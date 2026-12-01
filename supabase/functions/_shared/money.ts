// africa1: money in each country a business can join from, for emails and WhatsApp. The same table as
// src/constants/countries.js (the app and the site); tests/suites/money.mjs checks the two agree.

export const COUNTRY_CURRENCY: Record<string, string> = {
    PT: 'EUR', NG: 'NGN', AO: 'AOA', CM: 'XAF', CV: 'CVE', CI: 'XOF', CD: 'CDF', DZ: 'DZD', EG: 'EGP', ET: 'ETB',
    GH: 'GHS', KE: 'KES', MA: 'MAD', MZ: 'MZN', RW: 'RWF', SN: 'XOF', TN: 'TND', TZ: 'TZS', UG: 'UGX', ZA: 'ZAR',
    ZM: 'ZMW', ZW: 'USD',
}

// The signs on price lists where Intl has none of its own (it would print KES 1,500).
export const LOCAL_SIGN: Record<string, string> = { KES: 'KSh', TZS: 'TSh', UGX: 'USh', ETB: 'Br', MZN: 'MT', CDF: 'FC', DZD: 'DA', TND: 'DT', MAD: 'DH' }

export const currencyOf = (country: unknown) => COUNTRY_CURRENCY[String(country || '')] || 'EUR'

// Euros as Ireland writes them (or Portugal, in Portuguese), naira as Nigerians do, the rest by their
// usual short sign. Cents only when there are cents.
export const formatMoney = (amount: number, currency: unknown, opts: { lang?: string, decimals?: number } = {}) => {
    const cur = String(currency || 'EUR').toUpperCase()
    const decimals = opts.decimals ?? (Number.isInteger(amount) ? 0 : 2)
    const locale = cur === 'NGN' ? 'en-NG' : cur === 'EUR' ? (opts.lang === 'pt' ? 'pt-PT' : 'en-IE') : 'en'
    try {
        const intl = new Intl.NumberFormat(locale, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        const sign = LOCAL_SIGN[cur]
        return intl.formatToParts(amount).map((p) => (p.type === 'currency' && sign ? sign : p.value)).join('')
    } catch {
        return `${amount.toFixed(decimals)} ${cur}`
    }
}
