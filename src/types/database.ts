import type { CraftCategory } from './craftmitra';

export interface ProfileRow {
  id: string; // uuid referencing auth.users.id
  full_name: string | null;
  email: string | null;
  phone: string | null;
  default_address: string | null;
  default_city: string | null;
  default_pincode: string | null;
  role: 'buyer' | 'artisan' | 'admin';
  has_seller_access: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ArtisanRow {
  id: string;
  owner_user_id: string; // uuid referencing auth.users.id
  name: string;
  workshop_name: string;
  craft_tradition: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  years_experience: number;
  bio: string;
  gallery_type: 'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery';
  visiting_hours: string;
  specialties: CraftCategory[];
  portrait_key: string;
  portrait_url?: string | null;
  upcycles_waste: boolean;
  verified_direct: boolean;
  created_at?: string;
}
