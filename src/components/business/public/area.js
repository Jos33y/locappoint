// page1: the neighbourhood an owner typed is a place name ("Arroios", "Lekki Phase 1") or, often in Lagos,
// a landmark ("Opposite the yellow Mobil filling station"). A landmark belongs under the address in Find
// us, not after "Barbershop in", so only a short place name is used as the area.
const LANDMARK = /^(opposite|opp\.?|near|behind|beside|besides|by|off|along|close to|next to|after|before|inside|beneath|under|at|in front of|across|facing)\b/i

export const areaName = (neighbourhood) => {
    const area = String(neighbourhood || '').trim()
    if (!area || area.length > 32 || LANDMARK.test(area)) return ''
    return area
}
