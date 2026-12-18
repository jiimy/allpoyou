import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const POKEMON_LIST_FILTER_KEY = 'allpoyou:pokemon-list-filter';

export type PokemonListFilterMode = 'include' | 'exclude' | 'only';

export type PokemonListFilterKey =
  | 'mega'
  | 'gmax'
  | 'finalEvolution'
  | 'alola'
  | 'hisui'
  | 'galar'
  | 'paldea';

export const POKEMON_LIST_FILTER_KEYS: PokemonListFilterKey[] = [
  'mega',
  'gmax',
  'finalEvolution',
  'alola',
  'hisui',
  'galar',
  'paldea',
];

export const POKEMON_LIST_FILTER_LABELS: Record<PokemonListFilterKey, string> = {
  mega: '메가진화',
  gmax: '거다이',
  finalEvolution: '최종진화',
  alola: '알로라',
  hisui: '히스이',
  galar: '가라르',
  paldea: '팔데아',
};

export type PokemonListFilterOptions = Record<
  PokemonListFilterKey,
  PokemonListFilterMode
>;

export const DEFAULT_POKEMON_LIST_FILTERS: PokemonListFilterOptions = {
  mega: 'include',
  gmax: 'include',
  finalEvolution: 'include',
  alola: 'include',
  hisui: 'include',
  galar: 'include',
  paldea: 'include',
};

type PokemonListFilterState = PokemonListFilterOptions & {
  /** 전부포함 직전 스냅샷 (persist 안 함) */
  previousFilters: PokemonListFilterOptions | null;
  /** 사이드 메뉴 열림 (persist 안 함) */
  menuOpen: boolean;
  hasHydrated: boolean;
  setFilterMode: (key: PokemonListFilterKey, mode: PokemonListFilterMode) => void;
  includeAllFilters: () => void;
  restorePreviousFilters: () => void;
  setMenuOpen: (value: boolean) => void;
  toggleMenu: () => void;
  setHasHydrated: (value: boolean) => void;
};

type LegacyPersistedFilter = {
  excludeMega?: boolean;
  excludeGmax?: boolean;
  finalEvolutionOnly?: boolean;
  mega?: PokemonListFilterMode;
  gmax?: PokemonListFilterMode;
  finalEvolution?: PokemonListFilterMode;
  alola?: PokemonListFilterMode;
  hisui?: PokemonListFilterMode;
  galar?: PokemonListFilterMode;
  paldea?: PokemonListFilterMode;
};

function isFilterMode(value: unknown): value is PokemonListFilterMode {
  return value === 'include' || value === 'exclude' || value === 'only';
}

function migratePersistedFilters(
  persisted: LegacyPersistedFilter | undefined,
): PokemonListFilterOptions {
  const next = { ...DEFAULT_POKEMON_LIST_FILTERS };
  if (!persisted) return next;

  for (const key of POKEMON_LIST_FILTER_KEYS) {
    if (isFilterMode(persisted[key])) {
      next[key] = persisted[key];
    }
  }

  // v0 불리언 → 새 모드
  if (!isFilterMode(persisted.mega) && typeof persisted.excludeMega === 'boolean') {
    next.mega = persisted.excludeMega ? 'exclude' : 'include';
  }
  if (!isFilterMode(persisted.gmax) && typeof persisted.excludeGmax === 'boolean') {
    next.gmax = persisted.excludeGmax ? 'exclude' : 'include';
  }
  if (
    !isFilterMode(persisted.finalEvolution) &&
    typeof persisted.finalEvolutionOnly === 'boolean'
  ) {
    next.finalEvolution = persisted.finalEvolutionOnly ? 'only' : 'include';
  }

  return next;
}

export function pickPokemonListFilterOptions(
  state: PokemonListFilterOptions,
): PokemonListFilterOptions {
  return {
    mega: state.mega,
    gmax: state.gmax,
    finalEvolution: state.finalEvolution,
    alola: state.alola,
    hisui: state.hisui,
    galar: state.galar,
    paldea: state.paldea,
  };
}

export function countActivePokemonListFilters(
  filters: PokemonListFilterOptions,
): number {
  return POKEMON_LIST_FILTER_KEYS.reduce(
    (count, key) => count + (filters[key] !== 'include' ? 1 : 0),
    0,
  );
}

export const usePokemonListFilterStore = create<PokemonListFilterState>()(
  persist(
    (set) => ({
      ...DEFAULT_POKEMON_LIST_FILTERS,
      previousFilters: null,
      menuOpen: false,
      hasHydrated: false,
      setFilterMode: (key, mode) => set({ [key]: mode }),
      includeAllFilters: () =>
        set((state) => {
          const current = pickPokemonListFilterOptions(state);
          if (countActivePokemonListFilters(current) === 0) {
            return state;
          }
          return {
            ...DEFAULT_POKEMON_LIST_FILTERS,
            previousFilters: current,
          };
        }),
      restorePreviousFilters: () =>
        set((state) => {
          if (!state.previousFilters) return state;
          return {
            ...state.previousFilters,
            previousFilters: null,
          };
        }),
      setMenuOpen: (menuOpen) => set({ menuOpen }),
      toggleMenu: () => set((state) => ({ menuOpen: !state.menuOpen })),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: POKEMON_LIST_FILTER_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => pickPokemonListFilterOptions(state),
      migrate: (persisted) =>
        migratePersistedFilters(persisted as LegacyPersistedFilter | undefined),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
