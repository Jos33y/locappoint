// city1: which city and trade pages are published, for the links on Explore and on a business page.
import { supabase } from '../config/supabase'
import { placeIndex } from '../constants/places'

// From the places Explore already loaded: a place counts when it has a service someone can book.
export const indexFromPlaces = (places = []) => placeIndex(places.map((p) => ({ ...p, bookable: Boolean(p.firstService) })))

// A light read for a business page: names, trades and cities only, kept for the visit.
let once = null
export const loadPlaceIndex = () => {
    if (!once) {
        once = Promise.all([
            supabase.from('businesses')
                .select('id, slug, business_name, category, category_detail, market, neighbourhood, city, is_demo')
                .eq('is_active', true)
                .eq('is_review', false)
                .order('created_at', { ascending: true }),
            supabase.from('services').select('business_id').eq('is_active', true).eq('is_addon', false).gte('duration_minutes', 1),
        ]).then(([b, s]) => {
            if (b.error) throw b.error
            if (s.error) throw s.error
            const bookable = new Set((s.data || []).map((x) => x.business_id))
            return placeIndex((b.data || []).map((x) => ({ ...x, bookable: bookable.has(x.id) })))
        }).catch((err) => { once = null; throw err })
    }
    return once
}
