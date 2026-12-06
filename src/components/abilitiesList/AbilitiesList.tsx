'use client';

import Image from 'next/image';
import { type KeyboardEvent, useEffect, useMemo, useState } from 'react';

import { fetchPokemonList, type Pokemon } from '@/store/PokemonStore';
import { usePokemonPickStore } from '@/store/PokemonPickStore';
import { useTeamModalStore } from '@/store/TeamModalStore';
import { usePokemonListFilterStore } from '@/store/PokemonListFilterStore';
import {
  ALL_ABILITIES,
  filterAbilities,
  getAbilitySummary,
  getPokemonsWithAbilityFlags,
  isPokemonHiddenAbility,
  type PokemonWithAbilityFlag,
} from '@/utils/abilitySearch';
import { getPokemonStaticImage } from '@/utils/pokemonDisplay';
import { applyPokemonListFilters } from '@/utils/pokemonListFilter';
import SelectPokeModal from '@/components/portalModal/selectPokeModal/SelectPokeModal';
import { useUrlQueryParams } from '@/hooks/useUrlQueryParams';
import { usePochampsStore } from '@/store/PochampsStore';

import s from '@/app/abilities/abilities.module.scss';
import PokemonTooltip from '../pokemonTooltip/PokemonTooltip';

type AbilitiesListProps = {
  keyword?: string;
  /** 포켓몬 클릭 시 검색창(q)에 넣을 이름 */
  onPokemonSearch?: (pokemonName: string) => void;
};

function AbilityCard({
  nameKo,
  summary,
  matchedEntries,
  selected,
  onSelect,
  onPokemonSearch,
  onPokemonSelect,
  onPokemonViewInfo,
}: {
  nameKo: string;
  summary: string;
  matchedEntries: PokemonWithAbilityFlag[];
  selected: boolean;
  onSelect: () => void;
  onPokemonSearch: (pokemon: Pokemon) => void;
  onPokemonSelect: (pokemon: Pokemon) => void;
  onPokemonViewInfo: (pokemon: Pokemon) => void;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect();
    }
  };

  return (
    <article
      className={`${s.card} ${s.cardSelectable} ${selected ? s.cardSelected : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
    >
      <h3 className={s.name}>{nameKo}</h3>
      <p className={s.summary}>{summary}</p>

      {matchedEntries.length > 0 ? (
        <ul className={s.pokemonList}>
          {matchedEntries.map(({ pokemon, isHidden }) => {
            const imageUrl = getPokemonStaticImage(pokemon.images);

            return (
              <li
                key={pokemon.id}
                className={`${s.pokemonItem} ${s.pokemonItemSelectable} ${isHidden ? s.pokemonItemHidden : ''} pokemonTooltipHost`}
              >
                <button
                  type="button"
                  className={s.pokemonSearchBtn}
                  title={
                    isHidden
                      ? `${pokemon.nameKo} (숨특) — 검색`
                      : `${pokemon.nameKo} — 검색`
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    onPokemonSearch(pokemon);
                  }}
                >
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt=""
                      width={32}
                      height={32}
                      className={s.pokemonImage}
                    />
                  ) : null}
                  <span className={s.pokemonName}>{pokemon.nameKo}</span>
                  {isHidden ? (
                    <span>🔓</span>
                  ) : null}
                </button>
                <PokemonTooltip
                  onViewInfo={(event) => {
                    event.stopPropagation();
                    onPokemonViewInfo(pokemon);
                  }}
                  onAddToTeam={(event) => {
                    event.stopPropagation();
                    onPokemonSelect(pokemon);
                  }}
                />
              </li>
            );
          })}
        </ul>
      ) : selected ? (
        <p className={s.noPokemon}>해당 특성을 가진 포켓몬이 없습니다.</p>
      ) : null}
    </article>
  );
}

export default function AbilitiesList({
  keyword = '',
  onPokemonSearch,
}: AbilitiesListProps) {
  const { replaceParams, pushParams, parseIntParam } = useUrlQueryParams();
  const [pokemons, setPokemons] = useState<Pokemon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const setPendingPokemon = usePokemonPickStore(
    (state) => state.setPendingPokemon,
  );
  const setTeamModalOpen = useTeamModalStore((state) => state.setIsOpen);
  const excludeMega = usePokemonListFilterStore((state) => state.excludeMega);
  const excludeGmax = usePokemonListFilterStore((state) => state.excludeGmax);
  const finalEvolutionOnly = usePokemonListFilterStore(
    (state) => state.finalEvolutionOnly,
  );
  const pochampsEnabled = usePochampsStore((state) => state.enabled);
  const pochampsHydrated = usePochampsStore((state) => state.hasHydrated);
  const pochampsActive = pochampsHydrated && pochampsEnabled;

  const urlAbilityId = parseIntParam('abilityId');
  const urlPokemonId = parseIntParam('pokemonId');
  const trimmedKeyword = keyword.trim();
  const selectedAbilityId = urlAbilityId;

  const infoModalPokemon = useMemo(() => {
    if (urlPokemonId == null || loading) return null;
    return pokemons.find((entry) => entry.id === urlPokemonId) ?? null;
  }, [urlPokemonId, pokemons, loading]);

  useEffect(() => {
    let cancelled = false;

    fetchPokemonList()
      .then((list) => {
        if (!cancelled) setPokemons(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : '포켓몬 목록을 불러오지 못했습니다.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredPokemons = useMemo(
    () =>
      applyPokemonListFilters(pokemons, {
        excludeMega,
        excludeGmax,
        finalEvolutionOnly,
      }),
    [pokemons, excludeMega, excludeGmax, finalEvolutionOnly],
  );

  const filteredAbilities = useMemo(
    () => filterAbilities(ALL_ABILITIES, filteredPokemons, keyword),
    [filteredPokemons, keyword],
  );

  const handleAbilitySelect = (abilityId: number) => {
    const isDeselect = urlAbilityId === abilityId;

    if (isDeselect) {
      replaceParams({ abilityId: null, pokemonId: null });
      return;
    }

    // 특성 선택 시 검색어 비움 → 뒤로가기 복원 시 특성만 열린 상태 유지
    replaceParams({
      abilityId: String(abilityId),
      q: null,
      pokemonId: null,
    });
  };

  const handlePokemonSearch = (pokemon: Pokemon) => {
    const name = pokemon.nameKo;
    if (onPokemonSearch) {
      onPokemonSearch(name);
    } else {
      pushParams({
        q: name,
        abilityId: null,
        pokemonId: null,
      });
    }

    window.requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(
        'input[type="search"]',
      );
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  };

  const handlePokemonSelect = (pokemon: Pokemon) => {
    setPendingPokemon(pokemon);
    setTeamModalOpen(true);
  };

  const handlePokemonViewInfo = (pokemon: Pokemon) => {
    replaceParams({ pokemonId: String(pokemon.id) });
  };

  const handleCloseInfoModal = () => {
    replaceParams({ pokemonId: null });
  };

  if (loading) {
    return <p className={s.status}>특성 목록을 불러오는 중…</p>;
  }

  if (error) {
    return <p className={s.error}>{error}</p>;
  }

  return (
    <>
      <p className={s.resultCount}>
        {trimmedKeyword
          ? `${filteredAbilities.length.toLocaleString()}개 / ${ALL_ABILITIES.length.toLocaleString()}개`
          : `${filteredAbilities.length.toLocaleString()}개`}
      </p>

      <div className={s.grid}>
        {filteredAbilities.length > 0 ? (
          filteredAbilities.map((ability) => {
            const isSelected = selectedAbilityId === ability.id;
            const matchedEntries: PokemonWithAbilityFlag[] = isSelected
              ? getPokemonsWithAbilityFlags(filteredPokemons, ability.nameKo)
              : trimmedKeyword
                ? ability.matchedPokemons.map((pokemon) => ({
                    pokemon,
                    isHidden: isPokemonHiddenAbility(pokemon, ability.nameKo),
                  }))
                : [];

            return (
              <AbilityCard
                key={`${ability.id}:${pochampsActive ? 'pochams' : 'standard'}`}
                nameKo={ability.nameKo}
                summary={getAbilitySummary(ability.nameKo) ?? ability.summary}
                matchedEntries={matchedEntries}
                selected={isSelected}
                onSelect={() => handleAbilitySelect(ability.id)}
                onPokemonSearch={handlePokemonSearch}
                onPokemonSelect={handlePokemonSelect}
                onPokemonViewInfo={handlePokemonViewInfo}
              />
            );
          })
        ) : (
          <p className={s.empty}>검색 결과가 없습니다.</p>
        )}
      </div>

      {infoModalPokemon ? (
        <SelectPokeModal
          pokemon={infoModalPokemon}
          setOnModal={(open) => {
            if (!open) handleCloseInfoModal();
          }}
        />
      ) : null}
    </>
  );
}
