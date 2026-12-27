'use client'

import type {
  EnvironmentContextInfo,
  NearbyProvider,
  OfflineOutboxItem,
  RoadEnvironment,
  Vehicle,
  WeatherCondition,
} from '@/lib/api/types'

const DB_NAME = 'rescueroad_deadzone_v1'
const DB_VERSION = 1
const KV_STORE = 'kv'
const OUTBOX_STORE = 'outbox'

const KV_VEHICLES_KEY = 'vehicles_snapshot'
const KV_MECHANICS_KEY = 'mechanics_snapshot'
const LS_FALLBACK_PREFIX = 'rr_deadzone_fallback_'

export const OFFLINE_SIM_STORAGE_KEY = 'rr_simulate_offline'
export const OUTBOX_EVENT = 'rr-outbox-updated'
export const OFFLINE_SIM_EVENT = 'rr-offline-sim'

const DEADZONE_RADIUS_KM = 100
const STALE_CACHE_HOURS = 24

interface VehiclesSnapshot {
  vehicles: Vehicle[]
  cachedAt: number
}

interface MechanicsSnapshot {
  providers: NearbyProvider[]
  originLat: number
  originLng: number
  environment: EnvironmentContextInfo | null
  cachedAt: number
}

export interface RankedCachedMechanicsResult {
  mechanics: NearbyProvider[]
  cachedAt: number
  ageHours: number
  isStaleOver24h: boolean
  environment: EnvironmentContextInfo | null
}

function isBrowser(): boolean {
  return typeof window !== 'undefined'
}

export function getSimulateOffline(): boolean {
  if (!isBrowser()) return false
  try {
    return window.localStorage.getItem(OFFLINE_SIM_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setSimulateOffline(enabled: boolean): void {
  if (!isBrowser()) return
  try {
    if (enabled) {
      window.localStorage.setItem(OFFLINE_SIM_STORAGE_KEY, '1')
    } else {
      window.localStorage.removeItem(OFFLINE_SIM_STORAGE_KEY)
    }
    window.dispatchEvent(new Event(OFFLINE_SIM_EVENT))
  } catch {
    // Ignore storage quota / privacy mode restrictions
  }
}

function openDeadzoneDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isBrowser() || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(KV_STORE)) {
        db.createObjectStore(KV_STORE)
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'clientOutboxId' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  if (!isBrowser()) return
  try {
    const db = await openDeadzoneDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KV_STORE, 'readwrite')
      tx.objectStore(KV_STORE).put(value, key)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    try {
      window.localStorage.setItem(LS_FALLBACK_PREFIX + key, JSON.stringify(value))
    } catch {
      // Ignore storage errors
    }
  }
}

async function kvGet<T>(key: string): Promise<T | null> {
  if (!isBrowser()) return null
  try {
    const db = await openDeadzoneDb()
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(KV_STORE, 'readonly')
      const req = tx.objectStore(KV_STORE).get(key)
      req.onsuccess = () => {
        db.close()
        resolve((req.result as T | undefined) ?? null)
      }
      req.onerror = () => {
        db.close()
        reject(req.error)
      }
    })
  } catch {
    try {
      const raw = window.localStorage.getItem(LS_FALLBACK_PREFIX + key)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }
}

function readLocalStorageOutbox(): OfflineOutboxItem[] {
  if (!isBrowser()) return []
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_PREFIX + OUTBOX_STORE)
    return raw ? (JSON.parse(raw) as OfflineOutboxItem[]) : []
  } catch {
    return []
  }
}

function writeLocalStorageOutbox(items: OfflineOutboxItem[]): void {
  if (!isBrowser()) return
  try {
    window.localStorage.setItem(
      LS_FALLBACK_PREFIX + OUTBOX_STORE,
      JSON.stringify(items),
    )
  } catch {
    // Ignore storage errors
  }
}

function emitOutboxUpdated(): void {
  if (isBrowser()) {
    window.dispatchEvent(new Event(OUTBOX_EVENT))
  }
}

/**
 * Pure-JS fallback SHA-256 so integrity digests still match the Python backend
 * when running over a non-HTTPS local network URL where `crypto.subtle` is absent.
 */
function pureJsSha256Hex(asciiInput: string): string {
  const bytes = new TextEncoder().encode(asciiInput)
  const bitLen = bytes.length * 8
  const words: number[] = []

  for (let i = 0; i < bytes.length; i++) {
    words[i >> 2] = (words[i >> 2] ?? 0) | (bytes[i] << (24 - (i % 4) * 8))
  }
  words[bytes.length >> 2] =
    (words[bytes.length >> 2] ?? 0) | (0x80 << (24 - (bytes.length % 4) * 8))

  const paddedLen = (((bytes.length + 8) >> 6) + 1) * 16
  while (words.length < paddedLen) words.push(0)
  words[paddedLen - 2] = Math.floor(bitLen / 0x100000000)
  words[paddedLen - 1] = bitLen >>> 0

  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n))
  const w = new Array<number>(64)

  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[i + t] ?? 0
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3)
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10)
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, h] = H
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }
    H[0] = (H[0] + a) >>> 0
    H[1] = (H[1] + b) >>> 0
    H[2] = (H[2] + c) >>> 0
    H[3] = (H[3] + d) >>> 0
    H[4] = (H[4] + e) >>> 0
    H[5] = (H[5] + f) >>> 0
    H[6] = (H[6] + g) >>> 0
    H[7] = (H[7] + h) >>> 0
  }

  return H.map((v) => v.toString(16).padStart(8, '0')).join('')
}

/**
 * Matches Python `compute_outbox_checksum` byte-for-byte.
 */
export async function computeCanonicalSha256(params: {
  clientOutboxId: string
  vehicleId: number
  problemType: string
  latitude: number
  longitude: number
  clientCreatedAt: string
}): Promise<string> {
  const canonical =
    `${params.clientOutboxId}|${params.vehicleId}|${params.problemType.trim().toUpperCase()}|` +
    `${params.latitude.toFixed(6)}|${params.longitude.toFixed(6)}|${params.clientCreatedAt.trim()}`

  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(canonical)
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return pureJsSha256Hex(canonical)
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)))
}

export async function cacheVehicles(vehicles: Vehicle[]): Promise<void> {
  if (!vehicles.length) return
  const payload: VehiclesSnapshot = {
    vehicles,
    cachedAt: Date.now(),
  }
  await kvSet(KV_VEHICLES_KEY, payload)
}

export async function getCachedVehicles(): Promise<VehiclesSnapshot | null> {
  return kvGet<VehiclesSnapshot>(KV_VEHICLES_KEY)
}

export async function cacheRegionalMechanics(
  providers: NearbyProvider[],
  originLat: number,
  originLng: number,
  environment: EnvironmentContextInfo | null = null,
): Promise<void> {
  const payload: MechanicsSnapshot = {
    providers,
    originLat,
    originLng,
    environment,
    cachedAt: Date.now(),
  }
  await kvSet(KV_MECHANICS_KEY, payload)
}

export async function getOfflineCacheAgeMs(): Promise<number | null> {
  const snapshot = await kvGet<MechanicsSnapshot>(KV_MECHANICS_KEY)
  if (!snapshot || !snapshot.cachedAt) return null
  return Math.max(0, Date.now() - snapshot.cachedAt)
}

export async function getCachedMechanicsRanked(
  lat: number,
  lng: number,
): Promise<RankedCachedMechanicsResult | null> {
  const snapshot = await kvGet<MechanicsSnapshot>(KV_MECHANICS_KEY)
  if (!snapshot) return null

  const ageHours = Math.max(0, (Date.now() - snapshot.cachedAt) / (1000 * 60 * 60))
  const isStaleOver24h = ageHours >= STALE_CACHE_HOURS

  const envKind = snapshot.environment?.road_env ?? 'urban'
  const wKind = snapshot.environment?.weather ?? 'clear'
  const detour = envKind === 'motorway' ? 1.18 : envKind === 'remote' ? 1.42 : 1.32
  const baseSpeedKmh = envKind === 'motorway' ? 62 : envKind === 'remote' ? 32 : 26
  const weatherFactor = wKind === 'fog' ? 1.28 : wKind === 'rain' ? 1.18 : 1.0

  // Show ALL cached registered workshops (online + offline) within 100 km,
  // prioritizing online workshops first so drivers can call anyone in a dead zone.
  const ranked = snapshot.providers
    .map((p) => {
      const km = haversineKm(lat, lng, p.latitude, p.longitude)
      const roadKm = Math.round(km * detour * 10) / 10
      const etaMins = Math.max(3, Math.round((roadKm / baseSpeedKmh) * 60 * weatherFactor))
      const trust = p.bayesian_trust ?? Math.min(1, (p.rating || 4.2) / 5)
      const timeNorm = Math.max(0, 1 - etaMins / 120)
      const distNorm = Math.max(0, 1 - km / DEADZONE_RADIUS_KM)
      const localScore = 0.50 * timeNorm + 0.35 * trust + 0.15 * distNorm
      return {
        km,
        isAvailable: p.is_available !== false,
        localScore,
        item: {
          ...p,
          is_available: p.is_available !== false,
          distance: km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`,
          road_distance_km: roadKm,
          estimated_eta_minutes: etaMins,
          utility_score: Number(localScore.toFixed(3)),
        } as NearbyProvider,
      }
    })
    .filter((entry) => entry.km <= DEADZONE_RADIUS_KM)
    .sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) return a.isAvailable ? -1 : 1
      return b.localScore - a.localScore
    })
    .slice(0, 100)
    .map((entry) => entry.item)

  return {
    mechanics: ranked,
    cachedAt: snapshot.cachedAt,
    ageHours: Number(ageHours.toFixed(1)),
    isStaleOver24h,
    environment: snapshot.environment,
  }
}

export async function enqueueOutboxRequest(input: {
  vehicleId: number
  vehicleLabel: string
  registrationNumber?: string
  problemType: string
  description?: string
  latitude: number
  longitude: number
  targetProviderId?: number | null
  targetProviderName?: string | null
  roadEnv: RoadEnvironment
  weather: WeatherCondition
}): Promise<OfflineOutboxItem & { wasUpdated?: boolean }> {
  const normalizedProblem = input.problemType.trim().toUpperCase()
  const existingAll = await listOutboxRequests()
  const existingDup = existingAll.find(
    (x) =>
      x.vehicleId === input.vehicleId &&
      x.problemType.trim().toUpperCase() === normalizedProblem,
  )

  const randomSuffix = Math.random().toString(16).slice(2, 10)
  const clientOutboxId = existingDup
    ? existingDup.clientOutboxId
    : `rr-${Date.now()}-${randomSuffix}`
  const clientCreatedAt = new Date().toISOString()
  const latFixed = Number(input.latitude.toFixed(6))
  const lngFixed = Number(input.longitude.toFixed(6))

  const checksumSha256 = await computeCanonicalSha256({
    clientOutboxId,
    vehicleId: input.vehicleId,
    problemType: normalizedProblem,
    latitude: latFixed,
    longitude: lngFixed,
    clientCreatedAt,
  })

  const item: OfflineOutboxItem = {
    clientOutboxId,
    vehicleId: input.vehicleId,
    vehicleLabel: input.vehicleLabel,
    registrationNumber: input.registrationNumber,
    problemType: normalizedProblem,
    description: input.description?.trim() || undefined,
    latitude: latFixed,
    longitude: lngFixed,
    targetProviderId: input.targetProviderId ?? null,
    targetProviderName: input.targetProviderName ?? null,
    roadEnv: input.roadEnv,
    weather: input.weather,
    clientCreatedAt,
    checksumSha256,
    lastError: null,
  }

  try {
    const db = await openDeadzoneDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite')
      tx.objectStore(OUTBOX_STORE).put(item)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    const existing = readLocalStorageOutbox().filter(
      (x) => x.clientOutboxId !== item.clientOutboxId,
    )
    existing.push(item)
    writeLocalStorageOutbox(existing)
  }

  emitOutboxUpdated()
  return { ...item, wasUpdated: Boolean(existingDup) }
}

export async function listOutboxRequests(): Promise<OfflineOutboxItem[]> {
  if (!isBrowser()) return []
  let items: OfflineOutboxItem[] = []
  try {
    const db = await openDeadzoneDb()
    items = await new Promise<OfflineOutboxItem[]>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly')
      const req = tx.objectStore(OUTBOX_STORE).getAll()
      req.onsuccess = () => {
        db.close()
        resolve((req.result as OfflineOutboxItem[] | undefined) ?? [])
      }
      req.onerror = () => {
        db.close()
        reject(req.error)
      }
    })
  } catch {
    items = readLocalStorageOutbox()
  }
  return items.sort((a, b) => a.clientCreatedAt.localeCompare(b.clientCreatedAt))
}

export async function updateOutboxError(
  clientOutboxId: string,
  errorMessage: string,
): Promise<void> {
  if (!isBrowser()) return
  const all = await listOutboxRequests()
  const target = all.find((x) => x.clientOutboxId === clientOutboxId)
  if (!target) return
  const updated: OfflineOutboxItem = { ...target, lastError: errorMessage }

  try {
    const db = await openDeadzoneDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite')
      tx.objectStore(OUTBOX_STORE).put(updated)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    writeLocalStorageOutbox(
      all.map((x) => (x.clientOutboxId === clientOutboxId ? updated : x)),
    )
  }
  emitOutboxUpdated()
}

export async function removeOutboxRequest(clientOutboxId: string): Promise<void> {
  if (!isBrowser()) return
  try {
    const db = await openDeadzoneDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite')
      tx.objectStore(OUTBOX_STORE).delete(clientOutboxId)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    })
  } catch {
    writeLocalStorageOutbox(
      readLocalStorageOutbox().filter((x) => x.clientOutboxId !== clientOutboxId),
    )
  }
  emitOutboxUpdated()
}

export function buildOfflineSmsCommand(item: OfflineOutboxItem): string {
  const reg = (item.registrationNumber || `VEH${item.vehicleId}`)
    .replace(/\s+/g, '')
    .toUpperCase()
  return `HELP ${reg} ${item.latitude.toFixed(5)},${item.longitude.toFixed(5)} ${item.problemType}`
}
