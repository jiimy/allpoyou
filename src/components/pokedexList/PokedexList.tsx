'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  ALL_POKEMON_TYPES_KO,
  TYPE_COLOR,
} from '@/constants/pokemonTypeColor';
import {
  fetchPokemonList,
  filterPokemonByTagSelections,
  filterPokemonList,
  type Pokemon,
  type PokedexTagSelection,
} from '@/store/PokemonStore';
import { usePokemonPickStore } from '@/store/PokemonPickStore';
import { usePochampsStore } from '@/store/PochampsStore';
import { useTeamModalStore } from '@/store/TeamModalStore';
import { formatAbilityTooltipText } from '@/utils/abilitySearch';
import { filterPokemonByPochampsData } from '@/utils/pochampsMoves';
import { getPokemonStaticImage } from '@/utils/pokemonDisplay';
import { applyPokemonListFilters } from '@/utils/pokemonListFilter';
import SelectPokeModal from '@/components/portalModal/selectPokeModal/SelectPokeModal';
import PokemonTooltip from '@/components/pokemonTooltip/PokemonTooltip';
import type {
  PokedexStatSortRule,
  PokedexTypeSlotSort,
} from '@/components/pokedexStatSort/PokedexStatSort';
import {
  pickPokemonListFilterOptions,
  usePokemonListFilterStore,
} from '@/store/PokemonListFilterStore';
import { useShallow } from 'zustand/react/shallow';
import { usePokemonFavoriteStore } from '@/store/PokemonFavoriteStore';
import { useSearchHistoryStore } from '@/store/SearchHistoryStore';
import { useUrlQueryParams } from '@/hooks/useUrlQueryParams';

import s from './pokedex.module.scss';

const PAGE_SIZE = 16;
const EMPTY_FAVORITE_IDS: number[] = [];

function typeSlotRank(
  pokemon: Pokemon,
  tokens: string[],
  slot: PokedexTypeSlotSort,
): number {
  if (slot === 'front') {
    return tokens.includes(pokemon.types[0] ?? '') ? 0 : 1;
  }
  return pokemon.types.length > 1 && tokens.includes(pokemon.types[1] ?? '')
    ? 0
    : 1;
}

function getStatSortValue(
  pokemon: Pokemon,
  key: PokedexStatSortRule['key'],
): number {
  if (key === 'total') {
    const stored = Number(pokemon.total);
    if (Number.isFinite(stored)) return stored;
    return (
      Number(pokemon.H) +
      Number(pokemon.A) +
      Number(pokemon.B) +
      Number(pokemon.C) +
      Number(pokemon.D) +
      Number(pokemon.S)
    );
  }
  return Number(pokemon[key]);
}

function compareStatRules(
  a: Pokemon,
  b: Pokemon,
  rules: PokedexStatSortRule[],
): number {
  for (const rule of rules) {
    const av = getStatSortValue(a, rule.key);
    const bv = getStatSortValue(b, rule.key);
    if (!Number.isFinite(av) && !Number.isFinite(bv)) continue;
    if (!Number.isFinite(av)) return 1;
    if (!Number.isFinite(bv)) return -1;
    if (av === bv) continue;
    // asc: 작은 값 먼저 / desc: 큰 값 먼저
    return rule.direction === 'asc' ? av - bv : bv - av;
  }
  return 0;
}

function dualTypeRank(pokemon: Pokemon): number {
  return pokemon.types.length >= 2 ? 0 : 1;
}

function sortPokemonsComposite(
  list: Pokemon[],
  options: {
    typeSlotSort: PokedexTypeSlotSort | null;
    typeSearchTokens: string[] | null;
    dualTypeFirst: boolean;
    statSorts: PokedexStatSortRule[];
  },
): Pokemon[] {
  const { typeSlotSort, typeSearchTokens, dualTypeFirst, statSorts } = options;
  const hasTypeSlot =
    typeSlotSort != null &&
    typeSearchTokens != null &&
    typeSearchTokens.length > 0;
  const hasStatSort = statSorts.length > 0;

  if (!hasTypeSlot && !dualTypeFirst && !hasStatSort) return list;

  return list
    .map((pokemon, index) => ({ pokemon, index }))
    .sort((left, right) => {
      if (hasTypeSlot && typeSlotSort && typeSearchTokens) {
        const bySlot =
          typeSlotRank(left.pokemon, typeSearchTokens, typeSlotSort) -
          typeSlotRank(right.pokemon, typeSearchTokens, typeSlotSort);
        if (bySlot !== 0) return bySlot;
      }

      if (dualTypeFirst) {
        const byDual =
          dualTypeRank(left.pokemon) - dualTypeRank(right.pokemon);
        if (byDual !== 0) return byDual;
      }

      const byStats = compareStatRules(
        left.pokemon,
        right.pokemon,
        statSorts,
      );
      if (byStats !== 0) return byStats;

      const byNumber = left.pokemon.number - right.pokemon.number;
      if (byNumber !== 0) return byNumber;

      const byName = left.pokemon.nameKo.localeCompare(
        right.pokemon.nameKo,
        'ko',
      );
      if (byName !== 0) return byName;

      // 안정 정렬: 원래 순서 유지
      return left.index - right.index;
    })
    .map(({ pokemon }) => pokemon);
}

function PokemonCard({
  pokemon,
  onSelect,
  onViewInfo,
}: {
  pokemon: Pokemon;
  onSelect: () => void;
  onViewInfo: () => void;
}) {
  const [imageError, setImageError] = useState(false);
  const imageUrl = getPokemonStaticImage(pokemon.images);
  const isFavorite = usePokemonFavoriteStore((state) =>
    state.favoriteIds.includes(pokemon.id),
  );
  const toggleFavorite = usePokemonFavoriteStore((state) => state.toggleFavorite);

  useEffect(() => {
    setImageError(false);
  }, [imageUrl]);

  return (
    <article
      className={`${s.card} ${s.cardSelectable} pokemonTooltipHost`}
      tabIndex={0}
    >
      <button
        type="button"
        className={`${s.favoriteBtn} ${isFavorite ? s.favoriteBtnActive : ''}`}
        aria-label={isFavorite ? '즐겨찾기 해제' : '즐겨찾기 추가'}
        aria-pressed={isFavorite}
        onMouseDown={(event) => {
          // 포커스를 받지 않아 focus-within 툴팁이 남지 않게 함
          event.preventDefault();
        }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          toggleFavorite(pokemon.id);
          (event.currentTarget as HTMLButtonElement).blur();
        }}
      >
        <svg
          className={s.favoriteIcon}
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden
        >
          <path
            d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"
            fill={isFavorite ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      # {pokemon.number}
      {pokemon.tag ? <span className={s.tag}>{pokemon.tag}</span> : null}
      <div className={s.imageWrap}>
        {imageUrl && !imageError ? (
          <Image
            src={imageUrl}
            alt={pokemon.nameKo}
            width={96}
            height={96}
            className={s.image}
            unoptimized
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={s.imageFallback}>이미지 없음</span>
        )}
      </div>

      <h3 className={s.name}>{pokemon.nameKo}</h3>

      <div className={s.types}>
        {pokemon.types.map((type) => (
          <span
            key={type}
            className={s.typeBadge}
            style={{ background: TYPE_COLOR[type] ?? '#999' }}
          >
            {type}
          </span>
        ))}
      </div>

      <div className={s.stats}>
        <div className={s.statRow}>
          <div>HP</div>
          <div className={s.statCount}>{pokemon.H}</div>
          <div className="w-full bg-[#f8e5e5]" >
            <div style={{ width: `${(pokemon.H * 100) / 255}%` }} className="h-full bg-[#e02e2f]"></div>
          </div>
          <div>공격</div>
          <div className={s.statCount}>{pokemon.A}</div>
          <div className="w-full bg-[#faeee1]">
            <div style={{ width: `${(pokemon.A * 100) / 255}%` }} className="h-full bg-[#f67f08]"></div>
          </div>
          <div>방어</div>
          <div className={s.statCount}>{pokemon.B}</div>
          <div className="w-full bg-[#f4f4e1]">
            <div style={{ width: `${(pokemon.B * 100) / 255}%` }} className="h-full bg-[#efb906]"></div>
          </div>
          <div>특공</div>
          <div className={s.statCount}>{pokemon.C}</div>
          <div className="w-full bg-[#e7f1e5]">
            <div style={{ width: `${(pokemon.C * 100) / 255}%` }} className="h-full bg-[#419c2c]"></div>
          </div>
          <div>특방</div>
          <div className={s.statCount}>{pokemon.D}</div>
          <div className="w-full bg-[#e5eef8]">
            <div style={{ width: `${(pokemon.D * 100) / 255}%` }} className="h-full bg-[#2c7de5]"></div>
          </div>
          <div>스피드</div>
          <div className={s.statCount}>{pokemon.S}</div>
          <div className="w-full bg-[#f8ecf8]">
            <div style={{ width: `${(pokemon.S * 100) / 255}%` }} className="h-full bg-[#e771e7]"></div>
          </div>
          <div>총합</div>
          <div className={s.statCount}>{pokemon.total}</div>
        </div>
      </div>

      <div className={s.abilities}>
        {pokemon.ability.length > 0 ? (
          <span
            className={s.abilityLine}
            title={formatAbilityTooltipText(pokemon.ability)}
          >
            {pokemon.ability.join(', ')}
          </span>
        ) : null}
        {pokemon.s_ability.length > 0 ? (
          <span
            className={s.abilityLine}
            title={formatAbilityTooltipText(pokemon.s_ability)}
          >
            / 🔓 {pokemon.s_ability.join(', ')}
          </span>
        ) : null}
      </div>
      <PokemonTooltip
        onViewInfo={(event) => {
          event.stopPropagation();
          onViewInfo();
        }}
        onAddToTeam={(event) => {
          event.stopPropagation();
          onSelect();
        }}
      />
    </article>
  );
}

type PokedexListProps = {
  keyword?: string;
  tagSelections?: PokedexTagSelection[];
  statSorts?: PokedexStatSortRule[];
  typeSlotSort?: PokedexTypeSlotSort | null;
  dualTypeFirst?: boolean;
  typeSearchTokens?: string[] | null;
  selectedTypes?: string[];
  onAvailableTypesChange?: (types: string[]) => void;
};

export default function PokedexList({
  keyword = '',
  tagSelections = [],
  statSorts = [],
  typeSlotSort = null,
  dualTypeFirst = false,
  typeSearchTokens = null,
  selectedTypes = [],
  onAvailableTypesChange,
}: PokedexListProps) {
  const { replaceParams, parseIntParam } = useUrlQueryParams();
  const [pokemons, setPokemons] = useState<Pokemon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const setPendingPokemon = usePokemonPickStore((state) => state.setPendingPokemon);
  const setTeamModalOpen = useTeamModalStore((state) => state.setIsOpen);
  const pochampsEnabled = usePochampsStore((state) => state.enabled);
  const pochampsHydrated = usePochampsStore((state) => state.hasHydrated);
  const pochampsActive = pochampsHydrated && pochampsEnabled;
  const listFilters = usePokemonListFilterStore(
    useShallow(pickPokemonListFilterOptions),
  );
  const usesFavoriteTag = tagSelections.some((entry) => entry.tag === '즐겨찾기');
  // 즐겨찾기 탭이 꺼져 있으면 목록이 favorite 변경에 구독하지 않음 (별 아이콘만 카드에서 갱신)
  const favoriteIds = usePokemonFavoriteStore((state) =>
    usesFavoriteTag ? state.favoriteIds : EMPTY_FAVORITE_IDS,
  );
  const favoriteIdSet = useMemo(() => {
    if (!usesFavoriteTag) return undefined;
    return new Set(favoriteIds);
  }, [usesFavoriteTag, favoriteIds]);

  const urlPokemonId = parseIntParam('pokemonId');

  const handlePokemonSelect = (pokemon: Pokemon) => {
    setPendingPokemon(pokemon);
    setTeamModalOpen(true);
  };

  const handlePokemonViewInfo = (pokemon: Pokemon) => {
    replaceParams({ pokemonId: String(pokemon.id) });
    useSearchHistoryStore
      .getState()
      .addPokemonInfoEntry(pokemon.id, pokemon.nameKo);
  };

  const handleCloseInfoModal = () => {
    replaceParams({ pokemonId: null });
  };

  useEffect(() => {
    let cancelled = false;

    fetchPokemonList()
      .then((list) => {
        if (!cancelled) setPokemons(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '포켓몬 목록을 불러오지 못했습니다.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const sourcePokemons = useMemo(
    () => (pochampsActive ? filterPokemonByPochampsData(pokemons) : pokemons),
    [pokemons, pochampsActive],
  );

  const infoModalPokemon = useMemo(() => {
    if (urlPokemonId == null || loading) return null;
    return sourcePokemons.find((entry) => entry.id === urlPokemonId) ?? null;
  }, [urlPokemonId, sourcePokemons, loading]);

  const sortKeySig = statSorts
    .map((rule) => `${rule.key}:${rule.direction}`)
    .join(',');

  const baseFilteredPokemons = useMemo(
    () =>
      applyPokemonListFilters(
        filterPokemonByTagSelections(
          filterPokemonList(sourcePokemons, keyword),
          tagSelections,
          favoriteIdSet ? { favoriteIds: favoriteIdSet } : undefined,
        ),
        listFilters,
      ),
    [
      sourcePokemons,
      keyword,
      tagSelections,
      favoriteIdSet,
      listFilters,
    ],
  );

  const availableTypes = useMemo(() => {
    const present = new Set<string>();
    for (const pokemon of baseFilteredPokemons) {
      for (const type of pokemon.types) {
        if (type in TYPE_COLOR) present.add(type);
      }
    }
    return ALL_POKEMON_TYPES_KO.filter((type) => present.has(type));
  }, [baseFilteredPokemons]);

  useEffect(() => {
    onAvailableTypesChange?.(availableTypes);
  }, [availableTypes, onAvailableTypesChange]);

  const filteredPokemons = useMemo(() => {
    const typeFiltered =
      selectedTypes.length === 0
        ? baseFilteredPokemons
        : baseFilteredPokemons.filter((pokemon) =>
            selectedTypes.some((type) => pokemon.types.includes(type)),
          );

    return sortPokemonsComposite(typeFiltered, {
      typeSlotSort,
      typeSearchTokens,
      dualTypeFirst,
      statSorts,
    });
    // sortKeySig로 규칙 변경(3개 이상·방향 토글 포함)을 확실히 구독
  }, [
    baseFilteredPokemons,
    selectedTypes,
    sortKeySig,
    statSorts,
    typeSlotSort,
    dualTypeFirst,
    typeSearchTokens,
  ]);

  const visiblePokemons = filteredPokemons.slice(0, visibleCount);

  const hasMore = visibleCount < filteredPokemons.length;

  const tagKey = tagSelections
    .map((entry) => `${entry.mode}:${entry.tag}`)
    .join(',');
  // 즐겨찾기 탭이 켜진 경우에만 favoriteIds를 넣어 목록 리셋
  const favoriteFilterKey = usesFavoriteTag ? favoriteIds.join(',') : '';
  const selectedTypeKey = selectedTypes.join(',');
  const filterKey = `${keyword}\u0000${tagKey}\u0000${pochampsActive}\u0000${sortKeySig}\u0000${typeSlotSort ?? ''}\u0000${dualTypeFirst ? '1' : '0'}\u0000${JSON.stringify(listFilters)}\u0000${favoriteFilterKey}\u0000${selectedTypeKey}`;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filterKey]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(prev + PAGE_SIZE, filteredPokemons.length),
          );
        }
      },
      { rootMargin: '240px' },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
    // sortKeySig: 정렬 변경 시 grid remount 후에도 sentinel 재구독
  }, [filteredPokemons.length, hasMore, sortKeySig, visibleCount]);

  if (loading) {
    return <p className={s.status}>포켓몬 목록을 불러오는 중…</p>;
  }

  if (error) {
    return <p className={s.error}>{error}</p>;
  }

  const trimmedKeyword = keyword.trim();

  return (
    <>
      <p className={s.resultCount}>
        {trimmedKeyword
          ? `${filteredPokemons.length.toLocaleString()}마리 / ${sourcePokemons.length.toLocaleString()}마리`
          : `${filteredPokemons.length.toLocaleString()}마리${
              pochampsActive ? ' · 포챔스' : ''
            } / ${sourcePokemons.length.toLocaleString()}마리`}
      </p>

      <div className={s.grid} key={sortKeySig || 'default-sort'}>
        {visiblePokemons.length > 0 ? (
          visiblePokemons.map((pokemon) => (
            <PokemonCard
              key={pokemon.id}
              pokemon={pokemon}
              onSelect={() => handlePokemonSelect(pokemon)}
              onViewInfo={() => handlePokemonViewInfo(pokemon)}
            />
          ))
        ) : (
          <p className={s.empty}>검색 결과가 없습니다.</p>
        )}
      </div>
      {hasMore ? (
        <div ref={sentinelRef} className={s.sentinel} aria-hidden />
      ) : null}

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
