import { useEffect, useState } from 'react'
import NumberFlow from '@number-flow/react'
import { LOCAL_SIGN, currencyOf, moneyFormat, moneyLocale } from '../../constants/countries'

// A figure that rolls up to its value when it arrives and rolls between values when it changes.
// NumberFlow keeps the digits still for people who ask for reduced motion.
// It draws in its own shadow tree, so the exact figure also sits in the text, out of sight: screen
// readers, find on the page and copying all get the real amount, never a digit caught mid-roll.
const useArrived = (value) => {
    const [shown, setShown] = useState(0)
    useEffect(() => {
        const frame = requestAnimationFrame(() => setShown(value))
        return () => cancelAnimationFrame(frame)
    }, [value])
    return shown
}


// Money the way moneyFor writes it: naira for Nigeria, euro otherwise, cents only when there are cents.
export const RollMoney = ({ value, country, className }) => {
    const amount = Number(value) || 0
    const shown = useArrived(amount)
    const digits = Number.isInteger(amount) ? 0 : 2
    // africa1: the country's own currency and its usual sign.
    const currency = currencyOf(country)
    const locale = moneyLocale(currency)
    const sign = LOCAL_SIGN[currency]
    const format = sign
        ? { minimumFractionDigits: digits, maximumFractionDigits: digits }
        : { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }
    return (
        <>
            <span className="ui-visually-hidden">{moneyFormat(currency, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount)}</span>
            <NumberFlow className={className} value={shown} locales={locale} format={format} prefix={sign ? `${sign}\u00a0` : undefined} aria-hidden="true" />
        </>
    )
}

export const RollNumber = ({ value, className }) => {
    const target = Number(value) || 0
    const shown = useArrived(target)
    return (
        <>
            <span className="ui-visually-hidden">{String(target)}</span>
            <NumberFlow className={className} value={shown} aria-hidden="true" />
        </>
    )
}
