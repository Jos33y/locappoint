// 1.0.8: this phone, from our own Android plugin (android/app/src/main/java/.../LocaDevicePlugin.java).
// On the web, in an older app or when the plugin is missing, every answer is empty and nothing changes.
import { registerPlugin } from '@capacitor/core'
import { isNative, platform } from './native'

const LocaDevice = registerPlugin('LocaDevice')
const PLAY = 'com.android.vending'
// Transsion's brands, the phones most Nigerian clients and owners carry.
const SAVES_BATTERY = /\b(tecno|infinix|itel)\b/i

let once = null
export const deviceInfo = () => {
    // Tests set window.__locaPhone to pretend to be a phone (?phone= in the harness).
    if (typeof window !== 'undefined' && window.__locaPhone) return Promise.resolve(window.__locaPhone)
    if (!isNative() || platform() !== 'android') return Promise.resolve({})
    if (!once) once = LocaDevice.info().catch(() => ({}))
    return once
}

// Installed from Google Play: Play updates the app, so we never point at another download.
export const fromPlay = (info = {}) => info.installer === PLAY

// A phone that stops apps in the background unless told not to.
export const stopsInBackground = (info = {}) => SAVES_BATTERY.test(`${info.maker || ''} ${info.brand || ''}`)

export const openAppSettings = async () => {
    if (typeof window !== 'undefined' && window.__locaPhone) { window.__locaOpenedSettings = true; return true }
    try { await LocaDevice.openAppSettings(); return true } catch { return false }
}
