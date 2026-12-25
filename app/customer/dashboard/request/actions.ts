'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { backendFetch, parseDistanceKm } from '@/lib/api/backend'
import { getToken } from '@/lib/api/session'
import type {
  BreakdownRequest,
  EnvironmentContextInfo,
  NearbyProvider,
  RoadEnvironment,
  WeatherCondition,
} from '@/lib/api/types'

export async function submitBreakdownRequest(formData: FormData) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const problem_type = ((formData.get('problem_type') as string) || '').trim()
  const vehicle_id = Number(formData.get('vehicle_id'))
  const description = ((formData.get('description') as string) || '').trim() || null
  const latitude = parseFloat(formData.get('lat') as string)
  const longitude = parseFloat(formData.get('lng') as string)
  const targetMechanicRaw = formData.get('target_mechanic_id') as string | null
  const targetProviderId = targetMechanicRaw ? Number(targetMechanicRaw) : null
  const roadEnvRaw = ((formData.get('road_env') as string) || 'auto').trim()
  const weatherRaw = ((formData.get('weather') as string) || 'auto').trim()
  const road_env = ['auto', 'urban', 'motorway', 'remote'].includes(roadEnvRaw)
    ? roadEnvRaw
    : 'auto'
  const weather = ['auto', 'clear', 'rain', 'fog'].includes(weatherRaw)
    ? weatherRaw
    : 'auto'

  if (!vehicle_id || Number.isNaN(vehicle_id)) {
    return { error: 'Please select a vehicle.' }
  }

  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return { error: 'Location is required. Please allow GPS access.' }
  }

  // 1. Create breakdown request (status starts as PENDING)
  const { data: created, error: createError } = await backendFetch<BreakdownRequest>(
    '/api/v1/breakdowns',
    {
      method: 'POST',
      token,
      body: JSON.stringify({
        vehicle_id,
        problem_type,
        description,
        latitude,
        longitude,
      }),
    }
  )

  if (createError || !created) {
    return { error: createError || 'Could not create breakdown request.' }
  }

  // 2. Move breakdown to SEARCHING
  await backendFetch<BreakdownRequest>(`/api/v1/breakdowns/${created.id}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ status: 'SEARCHING' }),
  })

  // 3. Assign selected provider or auto-assign best nearby provider using GISTALL S_i
  const assignQuery = new URLSearchParams({
    radius_km: '50',
    road_env,
    weather,
  })
  if (targetProviderId && Number.isFinite(targetProviderId)) {
    assignQuery.set('provider_id', String(targetProviderId))
  }

  await backendFetch<BreakdownRequest>(
    `/api/v1/breakdowns/${created.id}/assign-provider?${assignQuery.toString()}`,
    {
      method: 'POST',
      token,
    }
  )

  revalidatePath('/customer/dashboard')
  revalidatePath('/customer/dashboard/history')
  redirect(`/customer/dashboard/request/${created.id}`)
}

export async function getNearbyMechanics(
  lat: number,
  lng: number,
  options: {
    serviceType?: string
    roadEnv?: RoadEnvironment
    weather?: WeatherCondition
  } = {}
) {
  const roadEnv = options.roadEnv || 'auto'
  const weather = options.weather || 'auto'

  const envParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    road_env: roadEnv,
    weather,
  })

  const nearbyParams = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    radius_km: '50',
    road_env: roadEnv,
    weather,
  })
  if (options.serviceType) {
    nearbyParams.set('service_type', options.serviceType)
  }

  const { data, error } = await backendFetch<NearbyProvider[]>(
    `/api/v1/location/nearby-providers?${nearbyParams.toString()}`
  )

  let envData: EnvironmentContextInfo | null = null
  if (data && data.length > 0 && data[0].detected_road_env && data[0].detected_weather) {
    const first = data[0]
    envData = {
      road_env: first.detected_road_env as 'urban' | 'motorway' | 'remote',
      weather: first.detected_weather as 'clear' | 'rain' | 'fog',
      road_label: first.road_label ?? first.detected_road_env ?? 'Road',
      weather_label: first.weather_label ?? first.detected_weather ?? 'Clear',
      temperature_c: first.temperature_c ?? null,
      visibility_m: null,
      traffic_factor: first.traffic_factor ?? 1.0,
      weather_factor: first.weather_factor ?? 1.0,
      source: first.environment_source ?? 'cache',
    }
  } else {
    const { data: fallbackEnv } = await backendFetch<EnvironmentContextInfo>(
      `/api/v1/location/environment?${envParams.toString()}`
    )
    envData = fallbackEnv ?? null
  }

  if (error || !data) {
    return {
      error: error || 'Could not fetch mechanics',
      mechanics: [],
      environment: envData,
    }
  }

  const mechanics = data.map((p) => ({
    id: String(p.id),
    shop_name: p.business_name,
    contact_name: p.contact_name,
    service_type: p.service_type,
    rating: p.rating,
    distance: parseDistanceKm(p.distance),
    distanceLabel: p.distance,
    current_lat: p.latitude,
    current_lng: p.longitude,
    phone: p.phone,
    geohash: p.geohash ?? null,
    bayesian_trust: p.bayesian_trust ?? 0.5,
    completed_jobs: p.completed_jobs ?? 0,
    estimated_eta_minutes: p.estimated_eta_minutes ?? null,
    road_distance_km: p.road_distance_km ?? null,
    utility_score: p.utility_score ?? null,
    traffic_factor: p.traffic_factor ?? 1.0,
    weather_factor: p.weather_factor ?? 1.0,
    astar_nodes_explored: p.astar_nodes_explored ?? null,
    dijkstra_nodes_explored: p.dijkstra_nodes_explored ?? null,
    dispatch_latency_ms: p.dispatch_latency_ms ?? null,
  }))

  return {
    mechanics,
    environment: envData ?? null,
  }
}

export async function cancelBreakdownRequest(requestId: number | string) {
  const token = await getToken()
  if (!token) return { error: 'Not authenticated' }

  const { error } = await backendFetch<null>(`/api/v1/breakdowns/${requestId}`, {
    method: 'DELETE',
    token,
  })

  if (error) return { error }

  revalidatePath('/customer/dashboard')
  revalidatePath('/customer/dashboard/history')
  return { success: true }
}
