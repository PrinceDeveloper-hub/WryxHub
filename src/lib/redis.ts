import { Redis } from '@upstash/redis'
import { Ratelimit } from '@upstash/ratelimit'

// Browser: VITE_* vars are injected by Vite; Node/Edge: use process.env fallback
const redisUrl = import.meta.env.VITE_UPSTASH_REDIS_REST_URL ?? process.env.UPSTASH_REDIS_REST_URL ?? ''
const redisToken = import.meta.env.VITE_UPSTASH_REDIS_REST_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? ''

export const redis = new Redis({
  url: redisUrl,
  token: redisToken,
})

// Rate limiter: 10 requests per 10 seconds per identifier (sliding window)
export const ratelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '10 s'),
  analytics: true,
})