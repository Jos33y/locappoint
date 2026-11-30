import { supabase } from '../config/supabase'
import { slugProblem } from '../constants/reservedSlugs'
import { timezoneForPlace } from '../constants/locations'
import { rowsFromWeek } from './hours'
import { claimStoredReferral } from './referrals'

export const BUSINESS_FIELDS =
    'id, business_name, slug, category, category_detail, city, neighbourhood, region, locality, country, timezone, description, address, logo_url, banner_url, is_active, launched_at, auto_confirm, cancel_cutoff_minutes, buffer_minutes, meeting_url, market, currency, service_zones, service_radius_km, lat, lng, base_zone, travel_base, travel_per_km, travel_min, travel_max'

// contact1: a business's phone, WhatsApp and email are closed to everyone but its owner, so they are
// never in BUSINESS_FIELDS; the owner gets them through business_contact and they are merged in here.
export const withContact = async (row) => {
    if (!row?.id) return row
    const { data, error } = await supabase.rpc('business_contact', { p_business: row.id })
    if (error) throw error
    return { ...row, ...(data || {}) }
}

export const slugFrom = (name) =>
    (name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60)
        .replace(/-+$/g, '')

export const checkSlug = async (slug) => {
    if (slugProblem(slug)) return 'invalid'
    const { data, error } = await supabase.rpc('slug_status', { p_slug: slug })
    if (error) throw error
    return data
}

export const loadSetup = async (businessId) => {
    const [business, services, hours] = await Promise.all([
        supabase.from('businesses').select(BUSINESS_FIELDS).eq('id', businessId).single(),
        supabase.from('services')
            .select('id, service_name, duration_minutes, price, description, is_active, is_addon, sort_order, modes, travel_fee, max_people, price_per, extra_person_minutes, call_via, call_ways, is_first')
            .eq('business_id', businessId)
            .order('sort_order')
            .order('service_name'),
        supabase.from('availability')
            .select('id, staff_id, day_of_week, start_time, end_time, is_active')
            .eq('business_id', businessId),
    ])
    for (const result of [business, services, hours]) {
        if (result.error) throw result.error
    }
    return { business: await withContact(business.data), services: services.data, hours: hours.data }
}

const detailsPayload = (details) => ({
    business_name: details.business_name.trim(),
    slug: details.slug,
    category: details.category,
    category_detail: details.category === 'other' ? details.categoryDetail.trim() : null,
    city: details.city.trim(),
    neighbourhood: details.neighbourhood?.trim() || null,
    country: details.country,
    // geo2: the state or district, and the area or town the business is in.
    region: details.region || null,
    locality: (details.neighbourhood?.trim() || details.city.trim()).slice(0, 80) || null,
    currency: details.country === 'NG' ? 'NGN' : details.country === 'PT' ? 'EUR' : undefined,
    timezone: timezoneForPlace(details.country, details.city.trim()),
    phone: details.phone,
    // The number LocAppoint reaches the business on. Never shown to clients.
    whatsapp: details.phone,
    // onboard1: the street address is asked with the place, on the first step.
    ...(details.address !== undefined ? { address: String(details.address).trim() || null } : {}),
})

export const findOwnBusiness = async (userId) => {
    const { data, error } = await supabase
        .from('businesses')
        .select('id, launched_at')
        .eq('user_id', userId)
        .maybeSingle()
    if (error) throw error
    return data
}

export const createDraft = async (userId, details) => {
    const { data, error } = await supabase
        .from('businesses')
        .insert({ ...detailsPayload(details), user_id: userId, is_active: false })
        .select(BUSINESS_FIELDS)
        .single()
    if (error) throw error
    claimStoredReferral().catch((err) => console.error('Referral claim failed:', err))
    return withContact(data)
}

export const updateBusiness = async (businessId, patch) => {
    const { data, error } = await supabase
        .from('businesses')
        .update(patch)
        .eq('id', businessId)
        .select(BUSINESS_FIELDS)
    if (error) throw error
    if (!data || data.length === 0) throw new Error('Update returned 0 rows for business ' + businessId)
    return withContact(data[0])
}

export const saveDetails = (businessId, details) => updateBusiness(businessId, detailsPayload(details))

export const serviceRow = (service, index) => ({
    service_name: service.service_name.trim(),
    duration_minutes: Number(service.duration_minutes),
    price: Number(String(service.price).replace(',', '.')),
    description: service.description?.trim() || null,
    is_active: service.is_active !== false,
    is_addon: service.is_addon === true,
    modes: (service.modes || []).filter((m) => ['at_business', 'at_client', 'online'].includes(m)).length
        ? (service.modes || []).filter((m) => ['at_business', 'at_client', 'online'].includes(m))
        : ['at_business'],
    travel_fee: (service.modes || []).includes('at_client') ? Number(String(service.travel_fee || 0).replace(',', '.')) || 0 : 0,
    max_people: Math.max(1, Math.min(10, Number(service.max_people) || 1)),
    price_per: Number(service.max_people) > 1 && service.price_per === 'person' ? 'person' : 'booking',
    extra_person_minutes: Number(service.max_people) > 1 && String(service.extra_person_minutes ?? '').trim() !== '' ? Number(service.extra_person_minutes) : null,
    call_via: service.call_via === 'link' ? 'link' : 'room',
    call_ways: ['video', 'audio'].filter((w) => (service.call_ways?.length ? service.call_ways : ['video', 'audio']).includes(w)),
    is_first: service.is_first === true && service.is_addon !== true,
    sort_order: index,
})

export const saveServices = async (businessId, services, previousIds) => {
    const keep = new Set(services.filter((s) => s.id).map((s) => s.id))
    const removed = previousIds.filter((id) => !keep.has(id))
    if (removed.length > 0) {
        const { error } = await supabase.from('services').delete().in('id', removed).eq('business_id', businessId)
        if (error) throw error
    }
    const saved = []
    for (const [index, service] of services.entries()) {
        const row = serviceRow(service, index)
        if (service.id) {
            const { data, error } = await supabase.from('services').update(row).eq('id', service.id).select('id')
            if (error) throw error
            if (!data || data.length === 0) throw new Error('Update returned 0 rows for service ' + service.id)
            saved.push({ ...service, id: service.id })
        } else {
            const { data, error } = await supabase
                .from('services')
                .insert({ ...row, business_id: businessId })
                .select('id')
                .single()
            if (error) throw error
            saved.push({ ...service, id: data.id })
        }
    }
    return saved
}

// The areas a business can cover for visits at the client's place, in its city's order.
// Whether free times in this city leave room to travel between visits (the city has regions).
export const travelsBetween = async (market) => {
    if (!market) return false
    const { count, error } = await supabase.from('market_regions').select('code', { count: 'exact', head: true }).eq('market', market)
    if (error) return false
    return (count || 0) > 0
}

export const loadZones = async (market) => {
    if (!market) return []
    const { data, error } = await supabase.from('market_zones').select('name').eq('market', market).order('sort_order')
    if (error) throw error
    return (data || []).map((z) => z.name)
}

export const serviceBookingCount = async (businessId, serviceId) => {
    const { count, error } = await supabase
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('service_id', serviceId)
    if (error) throw error
    return count || 0
}

const windowKey = (row) => `${row.day_of_week}|${row.start_time.slice(0, 5)}`

export const saveHours = async (businessId, week, existingRows, staffId = null) => {
    const current = existingRows.filter((r) => (r.staff_id || null) === staffId)
    const wanted = rowsFromWeek(week)
    const wantedByKey = new Map(wanted.map((r) => [windowKey(r), r]))
    const currentByKey = new Map(current.map((r) => [windowKey(r), r]))

    const removed = current.filter((r) => !wantedByKey.has(windowKey(r))).map((r) => r.id)
    if (removed.length > 0) {
        const { error } = await supabase.from('availability').delete().in('id', removed).eq('business_id', businessId)
        if (error) throw error
    }

    for (const row of wanted) {
        const existing = currentByKey.get(windowKey(row))
        if (!existing) continue
        if (existing.end_time.slice(0, 5) === row.end_time.slice(0, 5) && existing.is_active !== false) continue
        const { data, error } = await supabase
            .from('availability')
            .update({ end_time: row.end_time, is_active: true })
            .eq('id', existing.id)
            .select('id')
        if (error) throw error
        if (!data || data.length === 0) throw new Error('Update returned 0 rows for hours ' + existing.id)
    }

    const inserts = wanted
        .filter((r) => !currentByKey.has(windowKey(r)))
        .map((r) => ({ ...r, business_id: businessId, staff_id: staffId, is_active: true }))
    if (inserts.length > 0) {
        const { error } = await supabase.from('availability').insert(inserts)
        if (error) throw error
    }

    const { data, error } = await supabase
        .from('availability')
        .select('id, staff_id, day_of_week, start_time, end_time, is_active')
        .eq('business_id', businessId)
    if (error) throw error
    return data
}

export const goLive = (businessId) => updateBusiness(businessId, { is_active: true })

export const setupError = (error) => {
    if (error?.code === '23505' && /slug/.test(error.message || '')) return { field: 'slug', message: 'Someone just took that address. Try another.' }
    if (error?.code === '23505' && /one_per_owner/.test(error.message || '')) return { message: 'This account already has a business.' }
    if (error?.code === '23514' && /slug/.test(error.message || '')) return { field: 'slug', message: 'That address is not allowed. Try another.' }
    if (error?.code === '22023') return { message: error.message }
    return { message: 'Something went wrong. Check your connection and try again.' }
}
