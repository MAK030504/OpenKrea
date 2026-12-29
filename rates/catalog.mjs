export const kindNames = {
  image: 'Images', video: 'Video', edit: 'Image edits', avatar: 'Talking avatars',
  enhance: 'Image enlargement', upscale: 'Video enlargement',
}

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 9,
})
export const dollars = amount => currency.format(amount)
export const byValue = (a, b) => a.starting - b.starting || a.name.localeCompare(b.name)

function priceCard(model, today) {
  const matches = new Map()
  const offers = []
  for (const rate of model.providers) {
    if (rate.expires && rate.expires < today) continue
    const { resolution, mode, unit, provider, note } = rate
    const condition = [resolution || (!mode?.endsWith('×') && 'Size unspecified'), mode, note]
      .filter(Boolean).join(' · ')
    const offer = {
      ...rate, name: provider, url: rate.link || rate.source, condition,
      official: provider === 'ImagineArt',
    }
    offers.push(offer)
    // A matching model alone cannot establish the size, audio setting or billing basis.
    if (!resolution) continue
    const key = JSON.stringify([unit, resolution.toLowerCase(), mode])
    if (!matches.has(key)) matches.set(key, [])
    matches.get(key).push(offer)
  }
  if (!offers.length) return

  let savings = 0
  let savingAt
  for (const group of matches.values()) {
    const exact = group.filter(offer => !offer.approximate)
    if (new Set(exact.map(offer => offer.name)).size < 2) continue
    const low = Math.min(...exact.map(offer => offer.usd))
    const high = Math.max(...exact.map(offer => offer.usd))
    if (!group.some(offer => offer.usd < low)) {
      for (const offer of exact) offer.cheapest = offer.usd === low
    }
    if (group[0].unit === model.unit && high - low > savings) {
      savings = high - low
      savingAt = [group[0].resolution, group[0].mode].filter(Boolean).join(' · ')
    }
  }
  offers.sort((a, b) => Number(b.official) - Number(a.official) ||
    Number(b.unit === model.unit) - Number(a.unit === model.unit) ||
    a.usd - b.usd || a.name.localeCompare(b.name))
  const starting = Math.min(...offers
    .filter(offer => offer.unit === model.unit && !offer.approximate)
    .map(offer => offer.usd))
  return { ...model, offers, starting, savings, savingAt }
}

export function priceCards(snapshot, today = new Date().toISOString().slice(0, 10)) {
  return snapshot.models
    .filter(model => !model.deprecated_at)
    .map(model => priceCard(model, today))
    .filter(Boolean)
}
