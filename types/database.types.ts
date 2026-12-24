export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string
          phone: string
          role: 'customer' | 'mechanic' | 'admin'
          avatar_url: string | null
          created_at: string
        }
        Insert: {
          id: string
          full_name: string
          phone: string
          role: 'customer' | 'mechanic' | 'admin'
          avatar_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          full_name?: string
          phone?: string
          role?: 'customer' | 'mechanic' | 'admin'
          avatar_url?: string | null
          created_at?: string
        }
        Relationships: any[]
      }
      vehicles: {
        Row: {
          id: string
          owner_id: string
          make: string
          model: string
          vehicle_type: string
          registration_number: string
          color: string | null
          created_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          make: string
          model: string
          vehicle_type?: string
          registration_number: string
          color?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          make?: string
          model?: string
          vehicle_type?: string
          registration_number?: string
          color?: string | null
          created_at?: string
        }
        Relationships: any[]
      }
      mechanics: {
        Row: {
          id: string
          shop_name: string
          verification_status: string
          documents_url: string | null
          is_available: boolean
          location: string | null
        }
        Insert: {
          id: string
          shop_name: string
          verification_status?: string
          documents_url?: string | null
          is_available?: boolean
          location?: string | null
        }
        Update: {
          id?: string
          shop_name?: string
          verification_status?: string
          documents_url?: string | null
          is_available?: boolean
          location?: string | null
        }
        Relationships: any[]
      }
      breakdown_requests: {
        Row: {
          id: string
          customer_id: string
          mechanic_id: string | null
          vehicle_id: string | null
          problem_type: string
          description: string | null
          image_url: string | null
          location: string
          status: 'pending' | 'accepted' | 'en_route' | 'in_progress' | 'completed' | 'cancelled'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          customer_id: string
          mechanic_id?: string | null
          vehicle_id?: string | null
          problem_type: string
          description?: string | null
          image_url?: string | null
          location: string
          status?: 'pending' | 'accepted' | 'en_route' | 'in_progress' | 'completed' | 'cancelled'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          customer_id?: string
          mechanic_id?: string | null
          vehicle_id?: string | null
          problem_type?: string
          description?: string | null
          image_url?: string | null
          location?: string
          status?: 'pending' | 'accepted' | 'en_route' | 'in_progress' | 'completed' | 'cancelled'
          created_at?: string
          updated_at?: string
        }
        Relationships: any[]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      find_nearby_mechanics: {
        Args: {
          lat: number
          lng: number
          radius_meters: number
        }
        Returns: {
          mechanic_id: string
          shop_name: string
          verification_status: string
          documents_url: string | null
          distance: number
          full_name: string
          phone: string
        }[]
      }
    }
    Enums: {
      user_role: 'customer' | 'mechanic' | 'admin'
      request_status: 'pending' | 'accepted' | 'en_route' | 'in_progress' | 'completed' | 'cancelled'
      payment_status: 'pending' | 'completed' | 'failed' | 'refunded'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
