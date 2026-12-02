import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ensureStringArray } from '@/utils/pokemonNormalize';
import {
  parsePokemonBaseStats,
  type PokemonBaseStats,
} from '@/utils/pokemonBaseStats';

export const TEAM_SLOT_COUNT = 6;
export const MAX_TEAMS = 5;

export type TeamPokemonEvs = {
  H: number;
  A: number;
  B: number;
  C: number;
  D: number;
  S: number;
  total: number;
};

/** 66분배형 (저장·편집 기준) */
export const EV_TOTAL_MAX = 66;
export const EV_STAT_MAX = 32;
/** 510분배형 (표시용 변환) */
export const EV_TOTAL_MAX_CLASSIC = 510;
export const EV_STAT_MAX_CLASSIC = 252;
export const EV_STAT_KEYS = ['H', 'A', 'B', 'C', 'D', 'S'] as const;
export type EvStatKey = (typeof EV_STAT_KEYS)[number];
export type EvDisplayMode = '66' | '510';

export function createEmptyEvs(): TeamPokemonEvs {
  return { H: 0, A: 0, B: 0, C: 0, D: 0, S: 0, total: 0 };
}

/** 66분배 1포인트 → 510분배 실수치 (1→4, 이후 +8) */
export function stageToClassicEv(stage: number): number {
  if (stage <= 0) return 0;
  return 8 * stage - 4;
}

/**
 * 66분배값을 510분배값으로 변환.
 * 합이 510을 넘으면(예: 32/32/2 → 252/252/12) 초과분을 252 미만 스탯에서 깎아
 * 252/252/6처럼 맞춤.
 */
export function stagesToClassicEvs(stages: TeamPokemonEvs): TeamPokemonEvs {
  const values: Record<EvStatKey, number> = {
    H: stageToClassicEv(stages.H),
    A: stageToClassicEv(stages.A),
    B: stageToClassicEv(stages.B),
    C: stageToClassicEv(stages.C),
    D: stageToClassicEv(stages.D),
    S: stageToClassicEv(stages.S),
  };

  let total =
    values.H + values.A + values.B + values.C + values.D + values.S;

  if (total > EV_TOTAL_MAX_CLASSIC) {
    let excess = total - EV_TOTAL_MAX_CLASSIC;
    const partialKeys = EV_STAT_KEYS.filter(
      (key) => values[key] > 0 && values[key] < EV_STAT_MAX_CLASSIC,
    ).sort((a, b) => values[b] - values[a]);
    const maxKeys = EV_STAT_KEYS.filter(
      (key) => values[key] >= EV_STAT_MAX_CLASSIC,
    );
    for (const key of [...partialKeys, ...maxKeys]) {
      if (excess <= 0) break;
      const cut = Math.min(excess, values[key]);
      values[key] -= cut;
      excess -= cut;
    }
    total =
      values.H + values.A + values.B + values.C + values.D + values.S;
  }

  return { ...values, total };
}

export type TeamPokemonSlot = {
  pokemonId: number;
  nameKo: string;
  nameEn: string;
  types: string[];
  form?: string;
  /** 팀 슬롯 별명 (비어 있으면 미설정) */
  nickname?: string | null;
  abilityId: number | null;
  itemId: number | null;
  nature: string | null;
  teraType: string | null;
  moves: number[];
  evs: TeamPokemonEvs | null;
  /** [공식 일러스트 PNG, Showdown 애니 GIF] */
  images?: string[];
  /** 종족값 커스텀 시에만 저장 (미설정이면 dex 기본값) */
  baseStats?: PokemonBaseStats | null;
};

export type SavedTeam = {
  teamId: number;
  teamName: string;
  pokemons: (TeamPokemonSlot | null)[];
};

type PokemonTeamStoreState = {
  teams: SavedTeam[];
  activeTeamId: number;
  serverTeamsLoadedAt: number | null;
  setActiveTeamId: (teamId: number) => void;
  setTeamName: (teamId: number, teamName: string) => void;
  hydrateTeamsFromServer: (teams: SavedTeam[]) => void;
  syncActiveTeamPokemons: (pokemons: (TeamPokemonSlot | null)[]) => void;
  replaceTeamAtSlot: (
    teamId: number,
    teamName: string,
    pokemons: (TeamPokemonSlot | null)[],
  ) => void;
  updateActiveSlot: (
    index: number,
    patch: Partial<TeamPokemonSlot>,
  ) => void;
  getActiveTeam: () => SavedTeam | undefined;
  resetActiveTeam: () => void;
};

export const POKEMON_TEAM_PERSIST_KEY = 'allpoyou-pokemon-teams';

let loggedInSessionActive = false;
let sessionBootstrapped = false;
const sessionReadyListeners = new Set<() => void>();

export function enableLoggedInTeamSession() {
  loggedInSessionActive = true;
}

export function disableLoggedInTeamSession() {
  loggedInSessionActive = false;
  sessionBootstrapped = false;
}

export function isLoggedInTeamSessionActive() {
  return loggedInSessionActive;
}

export function isSessionTeamBootstrapped() {
  return sessionBootstrapped;
}

export function markSessionTeamBootstrapped() {
  sessionBootstrapped = true;
  sessionReadyListeners.forEach((listener) => listener());
}

export function subscribeSessionTeamReady(listener: () => void) {
  sessionReadyListeners.add(listener);
  return () => {
    sessionReadyListeners.delete(listener);
  };
}

export function isTeamStoreReadyForUse(): boolean {
  if (loggedInSessionActive) return sessionBootstrapped;
  const persist = usePokemonTeamStore.persist;
  if (!persist) return true;
  return persist.hasHydrated();
}

const conditionalTeamStorage = {
  getItem: (name: string) => {
    if (loggedInSessionActive) return null;
    return localStorage.getItem(name);
  },
  setItem: (name: string, value: string) => {
    if (loggedInSessionActive) return;
    localStorage.setItem(name, value);
  },
  removeItem: (name: string) => {
    localStorage.removeItem(name);
  },
};

function emptyPokemons(): (TeamPokemonSlot | null)[] {
  return Array.from({ length: TEAM_SLOT_COUNT }, () => null);
}

export function createDefaultTeams(): SavedTeam[] {
  return Array.from({ length: MAX_TEAMS }, (_, i) => ({
    teamId: i + 1,
    teamName: '',
    pokemons: emptyPokemons(),
  }));
}

export function normalizePersistedTeams(
  teams: SavedTeam[] | undefined,
): SavedTeam[] {
  return normalizeTeams(teams);
}

function normalizeTeams(teams: SavedTeam[] | undefined): SavedTeam[] {
  const defaults = createDefaultTeams();
  if (!teams?.length) return defaults;

  return defaults.map((defaultTeam) => {
    const saved = teams.find((t) => t.teamId === defaultTeam.teamId);
    if (!saved) return defaultTeam;

    const pokemons = Array.from({ length: TEAM_SLOT_COUNT }, (_, i) => {
      const slot = saved.pokemons?.[i];
      if (!slot?.pokemonId) return null;
      return {
        pokemonId: slot.pokemonId,
        nameKo: slot.nameKo ?? '',
        nameEn: slot.nameEn ?? '',
        types: ensureStringArray(slot.types),
        form: slot.form,
        nickname:
          typeof slot.nickname === 'string' && slot.nickname.trim()
            ? slot.nickname.trim()
            : null,
        abilityId: slot.abilityId ?? null,
        itemId: slot.itemId ?? null,
        nature: slot.nature ?? null,
        teraType: slot.teraType ?? null,
        moves: Array.isArray(slot.moves) ? slot.moves : [],
        evs: slot.evs ?? null,
        images: Array.isArray(slot.images) ? slot.images : undefined,
        baseStats: parsePokemonBaseStats(slot.baseStats),
      } satisfies TeamPokemonSlot;
    });

    return {
      teamId: defaultTeam.teamId,
      teamName: saved.teamName ?? '',
      pokemons,
    };
  });
}

export const usePokemonTeamStore = create<PokemonTeamStoreState>()(
  persist(
    (set, get) => ({
      teams: createDefaultTeams(),
      activeTeamId: 1,
      serverTeamsLoadedAt: null,

      setActiveTeamId: (teamId) => {
        if (teamId < 1 || teamId > MAX_TEAMS) return;
        set({ activeTeamId: teamId });
      },

      setTeamName: (teamId, teamName) =>
        set((state) => ({
          teams: state.teams.map((team) =>
            team.teamId === teamId ? { ...team, teamName } : team,
          ),
        })),

      hydrateTeamsFromServer: (teams) =>
        set({
          teams: normalizeTeams(teams),
          serverTeamsLoadedAt: Date.now(),
        }),

      syncActiveTeamPokemons: (pokemons) =>
        set((state) => {
          const normalized = Array.from(
            { length: TEAM_SLOT_COUNT },
            (_, i) => pokemons[i] ?? null,
          );
          return {
            teams: state.teams.map((team) =>
              team.teamId === state.activeTeamId
                ? { ...team, pokemons: normalized }
                : team,
            ),
          };
        }),

      replaceTeamAtSlot: (teamId, teamName, pokemons) =>
        set((state) => {
          if (teamId < 1 || teamId > MAX_TEAMS) return state;

          const normalized = Array.from(
            { length: TEAM_SLOT_COUNT },
            (_, index) => pokemons[index] ?? null,
          );

          return {
            activeTeamId: teamId,
            teams: state.teams.map((team) =>
              team.teamId === teamId
                ? { ...team, teamName, pokemons: normalized }
                : team,
            ),
          };
        }),

      updateActiveSlot: (index, patch) =>
        set((state) => {
          if (index < 0 || index >= TEAM_SLOT_COUNT) return state;
          return {
            teams: state.teams.map((team) => {
              if (team.teamId !== state.activeTeamId) return team;
              const current = team.pokemons[index];
              if (!current) return team;
              const next = [...team.pokemons];
              next[index] = { ...current, ...patch };
              return { ...team, pokemons: next };
            }),
          };
        }),

      getActiveTeam: () => {
        const { teams, activeTeamId } = get();
        return teams.find((t) => t.teamId === activeTeamId);
      },

      resetActiveTeam: () =>
        set((state) => ({
          teams: state.teams.map((team) =>
            team.teamId === state.activeTeamId
              ? { ...team, pokemons: emptyPokemons() }
              : team,
          ),
        })),
    }),
    {
      name: POKEMON_TEAM_PERSIST_KEY,
      storage: createJSONStorage(() => conditionalTeamStorage),
      partialize: (state) => ({
        teams: state.teams,
        activeTeamId: state.activeTeamId,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<PokemonTeamStoreState> | undefined;
        return {
          ...current,
          teams: normalizeTeams(saved?.teams),
          activeTeamId:
            saved?.activeTeamId != null &&
            saved.activeTeamId >= 1 &&
            saved.activeTeamId <= MAX_TEAMS
              ? saved.activeTeamId
              : current.activeTeamId,
        };
      },
    },
  ),
);

/** @deprecated enableLoggedInTeamSession 사용 */
export function pausePokemonTeamPersist() {
  enableLoggedInTeamSession();
}

/** @deprecated disableLoggedInTeamSession 사용 */
export function resumePokemonTeamPersist() {
  disableLoggedInTeamSession();
}

export function isPokemonTeamPersistWritesEnabled() {
  return !loggedInSessionActive;
}
