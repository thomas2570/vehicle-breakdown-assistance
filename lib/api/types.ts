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
  business_name: string
  contact_name: string
  phone: string
  service_type: ServiceType
  latitude: number
  longitude: number
  rating: number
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
