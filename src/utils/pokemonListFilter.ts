import type {
  PokemonListFilterKey,
  PokemonListFilterMode,
  PokemonListFilterOptions,
} from '@/store/PokemonListFilterStore';
import { DEFAULT_POKEMON_LIST_FILTERS } from '@/store/PokemonListFilterStore';
import type { Pokemon } from '@/store/PokemonStore';
import {
  isGmaxDisplayName,
  isGmaxEnglishName,
  isMegaDisplayName,
  isMegaEvolutionEnglishName,
  isRegionalForm,
} from '@/utils/pokemonName';

export type { PokemonListFilterOptions };

function matchesFilterKey(pokemon: Pokemon, key: PokemonListFilterKey): boolean {
  switch (key) {
    case 'mega':
      return (
        isMegaDisplayName(pokemon.nameKo) ||
        isMegaEvolutionEnglishName(pokemon.name)
      );
    case 'gmax':
      return (
        isGmaxDisplayName(pokemon.nameKo) || isGmaxEnglishName(pokemon.name)
      );
    case 'finalEvolution':
      return pokemon.grade === 3;
    case 'alola':
      return isRegionalForm(pokemon, 'alola');
    case 'hisui':
      return isRegionalForm(pokemon, 'hisui');
    case 'galar':
      return isRegionalForm(pokemon, 'galar');
    case 'paldea':
      return isRegionalForm(pokemon, 'paldea');
    default:
      return false;
  }
}

function passesMode(matches: boolean, mode: PokemonListFilterMode): boolean {
  if (mode === 'include') return true;
  if (mode === 'exclude') return !matches;
  return matches; // only
}

/** 전역 포켓몬 리스트 필터 (메가/거다이/최종진화/리전폼) */
export function applyPokemonListFilters<T extends Pokemon>(
  list: T[],
  options: Partial<PokemonListFilterOptions> = {},
): T[] {
  const filters: PokemonListFilterOptions = {
    ...DEFAULT_POKEMON_LIST_FILTERS,
    ...options,
  };

  const activeKeys = (
    Object.keys(filters) as PokemonListFilterKey[]
  ).filter((key) => filters[key] !== 'include');

  if (activeKeys.length === 0) return list;

  return list.filter((pokemon) =>
    activeKeys.every((key) =>
      passesMode(matchesFilterKey(pokemon, key), filters[key]),
    ),
  );
}
