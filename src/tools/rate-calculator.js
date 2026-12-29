// MIT, https://github.com/affromero/pricetoken/tree/566667d79a892f1b622889bda217d6c48a7eb12d/packages/sdk
// Use only the offline calculators. All prices come from the studio's dated snapshot.
import { calculateAvatarCost, calculateImageCost, calculateVideoCost } from 'pricetoken'

export function estimateTotal({ id, kind, unit }, usd, quantity, seconds) {
  if (!Number.isFinite(usd) || usd < 0 || !Number.isSafeInteger(quantity) || quantity < 1) return null
  if (unit === 'image' || unit === 'edit') {
    return calculateImageCost(id, usd, quantity).totalCost
  }
  if (unit === 'video') return usd * quantity
  if (unit !== 'second' || !Number.isSafeInteger(seconds) || seconds < 1) return null
  // PriceToken takes dollars per minute and duration in seconds.
  const calculate = kind === 'avatar' ? calculateAvatarCost : calculateVideoCost
  return calculate(id, usd * 60, seconds * quantity).totalCost
}
