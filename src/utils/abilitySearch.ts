import abilitiesData from '@/constants/abilities.json';

import type { Pokemon } from '@/store/PokemonStore';
import { usePochampsStore } from '@/store/PochampsStore';

export type AbilityListItem = {
  id: number;
  nameKo: string;
  summary: string;
  summaryPochams?: string;
};

type AbilityJsonEntry = {
  nameKo: string;
  summary: string;
  /** 포챔스 ON일 때 대체 설명 (없으면 summary 사용) */
  summaryPochams?: string;
};

export const ALL_ABILITIES: AbilityListItem[] = Object.entries(
  abilitiesData as Record<string, AbilityJsonEntry>,
)
  .map(([id, entry]) => ({
    id: Number(id),
    nameKo: entry.nameKo,
    summary: entry.summary,
    summaryPochams: entry.summaryPochams,
  }))
  .filter((entry) => Number.isFinite(entry.id))
  .sort((a, b) => a.nameKo.localeCompare(b.nameKo, 'ko'));

const ABILITY_SUMMARY_BY_NAME = Object.fromEntries(
  ALL_ABILITIES.map((ability) => [ability.nameKo, ability.summary]),
) as Record<string, string>;

const ABILITY_POCHAMS_SUMMARY_BY_NAME = Object.fromEntries(
  ALL_ABILITIES.filter((ability) => Boolean(ability.summaryPochams)).map(
    (ability) => [ability.nameKo, ability.summaryPochams as string],
  ),
) as Record<string, string>;

function isPochampsAbilityOverrideActive(): boolean {
  try {
    const { enabled, hasHydrated } = usePochampsStore.getState();
    return hasHydrated && enabled;
  } catch {
    return false;
  }
}

export function getAbilitySummary(
  abilityName: string | null | undefined,
): string | null {
  if (!abilityName) return null;
  const base = ABILITY_SUMMARY_BY_NAME[abilityName] ?? null;
  if (!base) return null;
  if (isPochampsAbilityOverrideActive()) {
    return ABILITY_POCHAMS_SUMMARY_BY_NAME[abilityName] ?? base;
  }
  return base;
}

export function formatAbilityTooltipText(abilityNames: string[]): string | undefined {
  if (abilityNames.length === 0) return undefined;

  return abilityNames
    .map((name) => {
      const summary = getAbilitySummary(name);
      return summary ? `${name}: ${summary}` : name;
    })
    .join('\n');
}

export type FilteredAbility = AbilityListItem & {
  matchedPokemons: Pokemon[];
};

function collectPokemonAbilities(pokemon: Pokemon): string[] {
  return [...pokemon.ability, ...pokemon.s_ability];
}

/** 해당 특성이 숨겨진 특성(숨특)인지 */
export function isPokemonHiddenAbility(
  pokemon: Pokemon,
  abilityName: string,
): boolean {
  return pokemon.s_ability.includes(abilityName);
}

export type PokemonWithAbilityFlag = {
  pokemon: Pokemon;
  isHidden: boolean;
};

export function getPokemonsWithAbilityName(
  pokemons: Pokemon[],
  abilityName: string,
): Pokemon[] {
  return sortPokemons(getPokemonsWithAbility(pokemons, abilityName));
}

/** 특성 보유 포켓몬 + 숨특 여부 (일반 특성 → 숨특 순) */
export function getPokemonsWithAbilityFlags(
  pokemons: Pokemon[],
  abilityName: string,
): PokemonWithAbilityFlag[] {
  return getPokemonsWithAbility(pokemons, abilityName)
    .map((pokemon) => ({
      pokemon,
      isHidden: isPokemonHiddenAbility(pokemon, abilityName),
    }))
    .sort((a, b) => {
      if (a.isHidden !== b.isHidden) return a.isHidden ? 1 : -1;
      return (
        a.pokemon.number - b.pokemon.number ||
        a.pokemon.nameKo.localeCompare(b.pokemon.nameKo, 'ko')
      );
    });
}

function getPokemonsWithAbility(pokemons: Pokemon[], abilityName: string): Pokemon[] {
  return pokemons.filter((pokemon) =>
    collectPokemonAbilities(pokemon).includes(abilityName),
  );
}

function sortPokemons(pokemons: Pokemon[]): Pokemon[] {
  return [...pokemons].sort(
    (a, b) => a.number - b.number || a.nameKo.localeCompare(b.nameKo, 'ko'),
  );
}

export function searchAbilities(keyword: string, limit = 1000): AbilityListItem[] {
  const q = keyword.trim();
  if (!q) return ALL_ABILITIES.slice(0, limit);

  const result: AbilityListItem[] = [];
  for (const ability of ALL_ABILITIES) {
    if (ability.nameKo.includes(q) || ability.summary.includes(q)) {
      result.push(ability);
      if (result.length >= limit) break;
    }
  }
  return result;
}

/** 포켓몬 이름, 특성 이름, 특성 설명으로 특성 목록을 필터링합니다. */
export function filterAbilities(
  abilities: AbilityListItem[],
  pokemons: Pokemon[],
  keyword: string,
): FilteredAbility[] {
  const q = keyword.trim();
  if (!q) {
    return abilities.map((ability) => ({ ...ability, matchedPokemons: [] }));
  }

  const qLower = q.toLowerCase();
  const pokemonsMatchingQuery = pokemons.filter(
    (pokemon) =>
      pokemon.nameKo.includes(q) ||
      pokemon.name.includes(q) ||
      pokemon.name.toLowerCase().includes(qLower),
  );

  const abilityNamesFromPokemon = new Set<string>();
  const pokemonsByAbilityName = new Map<string, Pokemon[]>();

  for (const pokemon of pokemonsMatchingQuery) {
    for (const abilityName of collectPokemonAbilities(pokemon)) {
      abilityNamesFromPokemon.add(abilityName);

      const group = pokemonsByAbilityName.get(abilityName) ?? [];
      if (!group.some((entry) => entry.id === pokemon.id)) {
        group.push(pokemon);
        pokemonsByAbilityName.set(abilityName, group);
      }
    }
  }

  return abilities
    .filter(
      (ability) =>
        ability.nameKo.includes(q) ||
        ability.summary.includes(q) ||
        abilityNamesFromPokemon.has(ability.nameKo),
    )
    .sort((a, b) => a.nameKo.localeCompare(b.nameKo, 'ko'))
    .map((ability) => {
      const matchedByText =
        ability.nameKo.includes(q) || ability.summary.includes(q);
      const nameMatchedPokemons = pokemonsByAbilityName.get(ability.nameKo) ?? [];

      const matchedPokemons = matchedByText
        ? getPokemonsWithAbility(pokemons, ability.nameKo)
        : nameMatchedPokemons;

      return {
        ...ability,
        matchedPokemons: sortPokemons(matchedPokemons),
      };
    });
}
