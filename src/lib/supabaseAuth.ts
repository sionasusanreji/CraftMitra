import { supabase, isSupabaseConfigured } from './supabase';
import type { Artisan, CraftCategory, UserSession } from '../types/craftmitra';
import type { ArtisanRow, ProfileRow } from '../types/database';

/**
 * Maps a snake_case PostgreSQL row from the artisans table into the
 * camelCase Artisan domain object used by the CraftMitra UI.
 */
export function mapArtisanRowToArtisan(row: ArtisanRow): Artisan {
  return {
    id: row.id,
    name: row.name,
    workshopName: row.workshop_name,
    craftTradition: row.craft_tradition,
    city: row.city,
    state: row.state,
    lat: Number(row.lat) || 26.9124,
    lng: Number(row.lng) || 75.7873,
    yearsExperience: row.years_experience ?? 8,
    bio: row.bio,
    galleryType: row.gallery_type || 'Rural Workshop',
    visitingHours: row.visiting_hours || 'Mon–Sat · 10:00 AM – 6:00 PM',
    specialties: (row.specialties as CraftCategory[]) || ['Pottery'],
    portraitKey: row.portrait_key || 'artisan-potter',
    portraitUrl: row.portrait_url ?? undefined,
    upcyclesWaste: Boolean(row.upcycles_waste),
    verifiedDirect: Boolean(row.verified_direct),
  };
}

/**
 * Builds a normalized UserSession from Auth user + optional profile + optional artisan.
 */
export function buildUserSession(
  user: { id: string; email?: string | null; user_metadata?: Record<string, any> },
  profile?: ProfileRow | null,
  artisan?: Artisan | null,
): UserSession {
  const metadata = user.user_metadata || {};
  const hasSellerAccess = Boolean(profile?.has_seller_access ?? metadata.role === 'artisan');
  const displayName =
    profile?.full_name?.trim() ||
    metadata.full_name?.trim() ||
    artisan?.name?.trim() ||
    (user.email ? user.email.split('@')[0] : 'Craft Patron');

  return {
    id: user.id,
    name: displayName,
    emailOrPhone: profile?.phone?.trim() || profile?.email?.trim() || user.email || '',
    hasBuyerAccess: true,
    hasSellerAccess,
    activeMode: hasSellerAccess ? 'artisan' : 'buyer',
    artisanId: artisan?.id,
    phone: profile?.phone?.trim() || undefined,
    defaultAddress: profile?.default_address?.trim() || undefined,
    defaultCity: profile?.default_city?.trim() || undefined,
    defaultPincode: profile?.default_pincode?.trim() || undefined,
  };
}

/**
 * Queries the profiles and artisans tables for a given user ID.
 */
export async function getUserProfileAndArtisan(userId: string): Promise<{
  profile: ProfileRow | null;
  artisan: Artisan | null;
  error: Error | null;
}> {
  if (!supabase) {
    return { profile: null, artisan: null, error: null };
  }

  try {
    // 1. Fetch user profile
    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profileErr) {
      console.warn('[CraftMitra Auth] Failed to fetch profile row:', profileErr.message);
    }

    const profile: ProfileRow | null = profileData;

    // 2. Fetch associated artisan studio if seller access is enabled
    let artisan: Artisan | null = null;
    if (profile?.has_seller_access) {
      const { data: artisanData, error: artisanErr } = await supabase
        .from('artisans')
        .select('*')
        .eq('owner_user_id', userId)
        .maybeSingle();

      if (artisanErr) {
        console.warn('[CraftMitra Auth] Failed to fetch artisan workshop row:', artisanErr.message);
      } else if (artisanData) {
        artisan = mapArtisanRowToArtisan(artisanData as ArtisanRow);
      }
    }

    return { profile, artisan, error: null };
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    return { profile: null, artisan: null, error };
  }
}

/**
 * Hydrates the user session on application mount from the persisted Supabase session.
 */
export async function hydrateUserSession(): Promise<UserSession | null> {
  if (!supabase || !isSupabaseConfigured) {
    return null;
  }

  try {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error || !session?.user) {
      return null;
    }

    const { profile, artisan } = await getUserProfileAndArtisan(session.user.id);
    return buildUserSession(session.user, profile, artisan);
  } catch (err) {
    console.warn('[CraftMitra Auth] Error hydrating active session:', err);
    return null;
  }
}

/**
 * Subscribes to real-time auth state changes and resolves profile + artisan details.
 */
export function subscribeToAuthChanges(
  onSessionChange: (session: UserSession | null) => void,
): { unsubscribe: () => void } {
  if (!supabase || !isSupabaseConfigured) {
    return { unsubscribe: () => {} };
  }

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    // Run asynchronously outside callback tick to prevent Supabase internal lock contention
    setTimeout(async () => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        onSessionChange(null);
        return;
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'INITIAL_SESSION' ||
        event === 'TOKEN_REFRESHED' ||
        event === 'USER_UPDATED'
      ) {
        const { profile, artisan } = await getUserProfileAndArtisan(session.user.id);
        const userSession = buildUserSession(session.user, profile, artisan);
        onSessionChange(userSession);
      }
    }, 0);
  });

  return {
    unsubscribe: () => subscription.unsubscribe(),
  };
}

/**
 * Signs in an existing user with email and password.
 */
export async function supabaseSignIn(credentials: {
  email: string;
  password: string;
}): Promise<{ session: UserSession | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });

    if (error) {
      return { session: null, error: error.message };
    }

    if (!data.user) {
      return { session: null, error: 'Sign in succeeded but user object was not returned.' };
    }

    let { profile, artisan } = await getUserProfileAndArtisan(data.user.id);

    // Auto-create basic profile if it does not exist yet
    if (!profile) {
      const defaultName = data.user.user_metadata?.full_name || credentials.email.split('@')[0];
      const { data: newProfile, error: upsertErr } = await supabase
        .from('profiles')
        .upsert({
          id: data.user.id,
          full_name: defaultName,
          email: data.user.email,
          role: 'buyer',
          has_seller_access: false,
        })
        .select()
        .maybeSingle();

      if (!upsertErr && newProfile) {
        profile = newProfile as ProfileRow;
      }
    }

    const session = buildUserSession(data.user, profile, artisan);
    return { session, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Unexpected authentication error occurred.',
    };
  }
}

export interface ArtisanRegistrationPayload {
  workshopName: string;
  craftSpecialty: CraftCategory;
  craftTradition?: string;
  city?: string;
  state?: string;
  lat?: number;
  lng?: number;
  yearsExperience?: number;
  bio?: string;
  galleryType?: 'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery';
  visitingHours?: string;
  specialties?: CraftCategory[];
  portraitKey?: string;
  upcyclesWaste?: boolean;
}

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'buyer' | 'artisan';
  artisanDetails?: ArtisanRegistrationPayload;
}

/**
 * Signs up a new user (buyer or artisan) and inserts corresponding profiles and artisans rows.
 */
export async function supabaseSignUp(
  params: SignUpParams,
): Promise<{ session: UserSession | null; error: string | null; emailConfirmationRequired?: boolean }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    const isArtisan = params.role === 'artisan';

    const userMetadata: Record<string, any> = {
      full_name: params.fullName.trim(),
      role: params.role,
      phone: params.phone?.trim() || null,
    };

    if (isArtisan && params.artisanDetails) {
      const details = params.artisanDetails;
      userMetadata.workshop_name = details.workshopName.trim();
      userMetadata.craft_specialty = details.craftSpecialty;
      userMetadata.craft_tradition =
        details.craftTradition?.trim() || `${details.craftSpecialty} Heritage Studio`;
      userMetadata.city = details.city?.trim() || 'Jaipur';
      userMetadata.state = details.state?.trim() || 'Rajasthan';
      userMetadata.bio = details.bio?.trim();
      userMetadata.years_experience = details.yearsExperience ?? 8;
      userMetadata.specialties = details.specialties || [details.craftSpecialty];
      userMetadata.portrait_key = details.portraitKey || 'artisan-potter';
      userMetadata.upcycles_waste = Boolean(details.upcyclesWaste);
    }

    const { data, error } = await supabase.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: userMetadata,
      },
    });

    if (error) {
      return { session: null, error: error.message };
    }

    const user = data.user;
    if (!user) {
      return { session: null, error: 'User registration failed to return user data.' };
    }

    // In Supabase, if an email already exists and email confirmation is on,
    // signUp returns a user with identities: [] to prevent email enumeration.
    if (user && Array.isArray(user.identities) && user.identities.length === 0) {
      return {
        session: null,
        error: 'An account with this email address already exists. Please sign in instead.',
      };
    }

    // Check if email confirmation is required (no session returned)
    if (!data.session) {
      return {
        session: null,
        error: null,
        emailConfirmationRequired: true,
      };
    }

    // When session is immediately active (email confirmation disabled in Supabase):
    let createdProfile: ProfileRow | null = null;
    try {
      const profilePayload: Partial<ProfileRow> = {
        id: user.id,
        full_name: params.fullName.trim(),
        email: params.email.trim(),
        phone: params.phone?.trim() || null,
        role: params.role,
        has_seller_access: isArtisan,
      };

      const { data: prof } = await supabase
        .from('profiles')
        .upsert(profilePayload)
        .select()
        .maybeSingle();

      createdProfile = prof as ProfileRow | null;
    } catch (profileErr) {
      console.warn('[CraftMitra Auth] Client profile sync notice:', profileErr);
    }

    let artisanObj: Artisan | null = null;

    if (isArtisan && params.artisanDetails) {
      const details = params.artisanDetails;
      const artisanId = `art-${user.id.slice(0, 8)}`;

      try {
        const artisanRowPayload = {
          id: artisanId,
          owner_user_id: user.id,
          name: params.fullName.trim(),
          workshop_name: details.workshopName.trim(),
          craft_tradition:
            details.craftTradition?.trim() || `${details.craftSpecialty} Heritage Studio`,
          city: details.city?.trim() || 'Jaipur',
          state: details.state?.trim() || 'Rajasthan',
          lat: details.lat ?? 26.9124,
          lng: details.lng ?? 75.7873,
          years_experience: details.yearsExperience ?? 8,
          bio:
            details.bio?.trim() ||
            `Direct-from-maker ${details.craftSpecialty.toLowerCase()} workshop founded by ${params.fullName.trim()}.`,
          gallery_type: details.galleryType || 'Rural Workshop',
          visiting_hours: details.visitingHours || 'Mon–Sat · 10:00 AM – 6:00 PM',
          specialties: details.specialties || [details.craftSpecialty],
          portrait_key: details.portraitKey || 'artisan-potter',
          upcycles_waste: Boolean(details.upcyclesWaste),
          verified_direct: false,
        };

        const { data: createdArtisanRow } = await supabase
          .from('artisans')
          .insert(artisanRowPayload)
          .select()
          .maybeSingle();

        if (createdArtisanRow) {
          artisanObj = mapArtisanRowToArtisan(createdArtisanRow as ArtisanRow);
        }
      } catch (artisanErr) {
        console.warn('[CraftMitra Auth] Client artisan sync notice:', artisanErr);
      }
    }

    const session = buildUserSession(user, createdProfile, artisanObj);
    return { session, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Registration failed due to an unexpected error.',
    };
  }
}

/**
 * Upgrades an authenticated buyer into an artisan.
 */
export async function supabaseUpgradeToArtisan(
  currentSession: UserSession,
  artisanDetails: ArtisanRegistrationPayload,
): Promise<{ session: UserSession | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { session: null, error: 'SUPABASE_NOT_CONFIGURED' };
  }

  try {
    // 1. Update profiles table
    const { error: profileErr } = await supabase
      .from('profiles')
      .update({
        has_seller_access: true,
        role: 'artisan',
      })
      .eq('id', currentSession.id);

    if (profileErr) {
      return { session: null, error: profileErr.message };
    }

    // 2. Insert workshop into artisans table
    const artisanId = `art-${currentSession.id.slice(0, 8)}`;
    const { data: createdArtisan, error: artisanErr } = await supabase
      .from('artisans')
      .insert({
        id: artisanId,
        owner_user_id: currentSession.id,
        name: currentSession.name,
        workshop_name: artisanDetails.workshopName.trim(),
        craft_tradition:
          artisanDetails.craftTradition?.trim() ||
          `${artisanDetails.craftSpecialty} Heritage Studio`,
        city: artisanDetails.city?.trim() || 'Jaipur',
        state: artisanDetails.state?.trim() || 'Rajasthan',
        lat: artisanDetails.lat ?? 26.9124,
        lng: artisanDetails.lng ?? 75.7873,
        years_experience: artisanDetails.yearsExperience ?? 8,
        bio:
          artisanDetails.bio?.trim() ||
          `Direct-from-maker ${artisanDetails.craftSpecialty.toLowerCase()} workshop founded by ${currentSession.name}.`,
        gallery_type: artisanDetails.galleryType || 'Rural Workshop',
        visiting_hours: artisanDetails.visitingHours || 'Mon–Sat · 10:00 AM – 6:00 PM',
        specialties: artisanDetails.specialties || [artisanDetails.craftSpecialty],
        portrait_key: artisanDetails.portraitKey || 'artisan-potter',
        upcycles_waste: Boolean(artisanDetails.upcyclesWaste),
        verified_direct: false,
      })
      .select()
      .maybeSingle();

    if (artisanErr) {
      return { session: null, error: artisanErr.message };
    }

    const nextSession: UserSession = {
      ...currentSession,
      hasSellerAccess: true,
      activeMode: 'artisan',
      artisanId: createdArtisan ? (createdArtisan as ArtisanRow).id : artisanId,
    };

    return { session: nextSession, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err.message : 'Failed to upgrade account.',
    };
  }
}

/**
 * Signs out the currently active Supabase user session.
 */
export async function supabaseSignOut(): Promise<void> {
  if (!supabase || !isSupabaseConfigured) return;
  try {
    await supabase.auth.signOut();
  } catch (err) {
    console.warn('[CraftMitra Auth] Error signing out from Supabase:', err);
  }
}
