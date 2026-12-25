export type UserRole = 'customer' | 'mechanic' | 'admin'

export type BreakdownStatus =
  | 'PENDING'
  | 'SEARCHING'
  | 'PROVIDER_ASSIGNED'
  | 'PROVIDER_EN_ROUTE'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'

export type ServiceType =
  | 'MECHANIC'
  | 'TOWING'
  | 'TYRE_REPAIR'
  | 'BATTERY'
  | 'FUEL_DELIVERY'
  | 'EV_CHARGING'
  | 'ROADSIDE_ASSISTANCE'

export type RoadEnvironment = 'auto' | 'urban' | 'motorway' | 'remote'
export type WeatherCondition = 'auto' | 'clear' | 'rain' | 'fog'
export type PaymentStatus =
  | 'NONE'
  | 'QUOTED'
  | 'AUTHORIZED'
  | 'ARRIVED'
  | 'CAPTURED'
  | 'DISPUTED'

export interface EnvironmentContextInfo {
  road_env: 'urban' | 'motorway' | 'remote'
  weather: 'clear' | 'rain' | 'fog'
  road_label: string
  weather_label: string
  temperature_c?: number | null
  visibility_m?: number | null
  traffic_factor: number
  weather_factor: number
  source: string
}

export interface BackendUser {
  id: number
  full_name: string
  email: string
  phone: string
  role: UserRole
}

export interface TokenResponse {
  access_token: string
  token_type: string
}

export interface Vehicle {
  id: number
  user_id: number
  registration_number: string
  make: string
  model: string
  vehicle_type: string
}

export interface Provider {
  id: number
  user_id?: number | null
  business_name: string
  contact_name: string
  phone: string
  service_type: ServiceType
  latitude: number
  longitude: number
  geohash?: string | null
  rating: number
  completed_jobs?: number
  is_available: boolean
  created_at: string
  updated_at: string
}

export interface NearbyProvider {
  id: number
  business_name: string
  contact_name: string
  phone: string
  service_type: string
  latitude: number
  longitude: number
  rating: number
  is_available: boolean
  distance: string
  geohash?: string | null
  bayesian_trust?: number
  completed_jobs?: number
  estimated_eta_minutes?: number | null
  road_distance_km?: number | null
  utility_score?: number | null
  traffic_factor?: number
  weather_factor?: number
  astar_nodes_explored?: number | null
  dijkstra_nodes_explored?: number | null
  dispatch_latency_ms?: number | null
  detected_road_env?: string | null
  detected_weather?: string | null
  road_label?: string | null
  weather_label?: string | null
  temperature_c?: number | null
  environment_source?: string | null
}

export interface BreakdownRequest {
  id: number
  user_id: number
  vehicle_id: number
  provider_id: number | null
  problem_type: string
  description: string | null
  latitude: number
  longitude: number
  status: BreakdownStatus
  dispatch_score?: number | null
  dispatch_eta_minutes?: number | null
  dispatch_trust_score?: number | null
  dispatch_distance_km?: number | null
  dispatch_latency_ms?: number | null
  dispatch_road_env?: string | null
  dispatch_weather?: string | null
  arrival_distance_meters?: number | null
  arrival_verified?: boolean
  payment_status?: PaymentStatus
  quoted_amount?: number | null
  quote_notes?: string | null
  escrow_token?: string | null
  dispute_reason?: string | null
  customer_rating?: number | null
  customer_review?: string | null
  client_outbox_id?: string | null
  created_at: string
  customer_name?: string | null
  customer_phone?: string | null
  vehicle_make?: string | null
  vehicle_model?: string | null
  vehicle_registration?: string | null
  provider_name?: string | null
  provider_phone?: string | null
  provider_latitude?: number | null
  provider_longitude?: number | null
  provider_updated_at?: string | null
}

export interface OfflineOutboxItem {
  clientOutboxId: string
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
  clientCreatedAt: string
  checksumSha256: string
  lastError?: string | null
}
