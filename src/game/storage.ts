import { DEFAULT_USER_SETTINGS } from '../shared/constants.ts';
import type { LocalProfile, MatchResult, UserSettings } from '../shared/types.ts';

const SETTINGS_KEY = 'color_clash_settings_v1';
const PROFILE_KEY = 'color_clash_profile_v1';
const SESSION_KEY = 'color_clash_session_v1';
const GUEST_TOKEN_KEY = 'color_clash_guest_token_v1';

export function loadGuestToken(): string | null {
  try {
    return localStorage.getItem(GUEST_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveGuestToken(token: string | null): void {
  try {
    if (!token) localStorage.removeItem(GUEST_TOKEN_KEY);
    else localStorage.setItem(GUEST_TOKEN_KEY, token);
  } catch {
    // ignore storage quota errors
  }
}

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...DEFAULT_USER_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalProfile>;
      if (parsed.displayName && parsed.characterId) {
        return {
          displayName: parsed.displayName,
          characterId: parsed.characterId,
          matchesPlayed: parsed.matchesPlayed ?? 0,
          wins: parsed.wins ?? 0,
          bestTerritoryPct: parsed.bestTerritoryPct ?? 0,
          totalTilesCaptured: parsed.totalTilesCaptured ?? 0,
        };
      }
    }
  } catch {
    // fall through
  }
  return {
    displayName: `Painter${Math.floor(10 + Math.random() * 89)}`,
    characterId: 'coral',
    matchesPlayed: 0,
    wins: 0,
    bestTerritoryPct: 0,
    totalTilesCaptured: 0,
  };
}

export function saveLocalProfile(profile: LocalProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function recordMatchIntoProfile(
  profile: LocalProfile,
  result: MatchResult,
  myPlayerId: string
): LocalProfile {
  const mine = result.entries.find((e) => e.playerId === myPlayerId);
  if (!mine) return profile;
  const won = !result.isDraw && result.winnerId === myPlayerId;
  const next: LocalProfile = {
    ...profile,
    matchesPlayed: profile.matchesPlayed + 1,
    wins: profile.wins + (won ? 1 : 0),
    bestTerritoryPct: Math.max(profile.bestTerritoryPct, mine.territoryPct),
    totalTilesCaptured: profile.totalTilesCaptured + mine.tilesCaptured,
  };
  saveLocalProfile(next);
  return next;
}

export interface RoomReconnectSession {
  roomCode: string;
  playerToken: string;
  playerId: string;
}

/**
 * Stored in sessionStorage (per tab) so opening two tabs in the same browser
 * cleanly acts as two independent multiplayer players during testing.
 */
export function saveRoomSession(session: RoomReconnectSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function loadRoomSession(): RoomReconnectSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RoomReconnectSession;
  } catch {
    return null;
  }
}
