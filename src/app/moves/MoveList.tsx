'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import {
  MOVE_DAMAGE_CLASS_OPTIONS,
  MOVE_SORT_OPTIONS,
  MOVE_TYPE_OPTIONS,
  type MoveDamageClassFilter,
  type MoveSortDirection,
  type MoveSortKey,
} from '@/constants/moveFilters';
import { TYPE_COLOR } from '@/constants/pokemonTypeColor';
import type { MoveDbEntry } from '@/types/move';
import {
  fetchPokemonList,
  getCachedPokemonList,
  type Pokemon,
} from '@/store/PokemonStore';
import {
  formatMoveStat,
  getDamageClassLabel,
  getMoveDescription,
  getMoveTypeKo,
  resolveMoveStat,
  sortMoves,
} from '@/utils/moveDisplay';

import s from './moves.module.scss';
import PokemonTooltip from '@/components/pokemonTooltip/PokemonTooltip';
import { FilterButton } from '@/components/button/Button';
import { getNamuWikiNameKo } from '@/utils/pokemonName';

const PAGE_SIZE = 30;

type LearnablePokemon = { id: number; number: number; nameKo: string };
type LearnableStatSortKey = 'H' | 'A' | 'C' | 'B' | 'D' | 'S';
type LearnableStatSortDirection = 'asc' | 'desc';

const LEARNABLE_STAT_SORT_OPTIONS: {
  key: LearnableStatSortKey;
  label: string;
}[] = [
    { key: 'H', label: 'HP' },
    { key: 'A', label: '공격' },
    { key: 'C', label: '특공' },
    { key: 'B', label: '방어' },
    { key: 'D', label: '특방' },
    { key: 'S', label: '스피드' },
  ];

const FALLBACK_TYPE_BORDER = '#e0e0e0';

/** 타입 1개: 전체 border / 2개: 왼쪽=1타입, 오른쪽=2타입 (+ hover 배경용 CSS 변수) */
function getLearnableTypeStyle(
  types: string[] | undefined,
): CSSProperties | undefined {
  if (!types || types.length === 0) return undefined;

  const left = TYPE_COLOR[types[0]] ?? FALLBACK_TYPE_BORDER;
  if (types.length === 1) {
    return {
      borderColor: left,
      ['--learnable-hover-bg' as string]: left,
    };
  }

  const right = TYPE_COLOR[types[1]] ?? left;
  return {
    borderLeftColor: left,
    borderRightColor: right,
    borderTopColor: left,
    borderBottomColor: right,
    ['--learnable-hover-bg' as string]: `linear-gradient(90deg, ${left} 50%, ${right} 50%)`,
  };
}

function MoveRow({
  move,
  onMoveClick,
  onMoveSearch,
  searchDisabled = false,
  pochampsActive = false,
}: {
  move: MoveDbEntry;
  onMoveClick?: (move: MoveDbEntry) => void;
  onMoveSearch?: (move: MoveDbEntry) => void;
  searchDisabled?: boolean;
  pochampsActive?: boolean;
}) {
  const typeKo = getMoveTypeKo(move.type);

  return (
    <li className={`${s.item} pokemonTooltipHost`}>
      <PokemonTooltip
        viewInfoLabel="기술검색"
        addToTeamLabel="기술부여"
        viewInfoDisabled={searchDisabled}
        onViewInfo={(event) => {
          event.stopPropagation();
          if (searchDisabled) return;
          onMoveSearch?.(move);
        }}
        onAddToTeam={(event) => {
          event.stopPropagation();
          onMoveClick?.(move);
        }}
      />
      <h3 className={s.name}>{move.koreanName}</h3>
      <p className={s.description}>
        {getMoveDescription(move, pochampsActive)}
      </p>
      <p className={s.meta}>
        <span>
          <span className={s.metaLabel}>타입 </span>
          <span
            className={s.typeBadge}
            style={{ background: TYPE_COLOR[typeKo] ?? '#999' }}
          >
            {typeKo}
          </span>
        </span>
        <span>
          <span className={s.metaLabel}>분류 </span>
          {getDamageClassLabel(move.damage_class)}
        </span>
        <span>
          <span className={s.metaLabel}>위력 </span>
          {formatMoveStat(resolveMoveStat(move.power, pochampsActive))}
        </span>
        <span>
          <span className={s.metaLabel}>명중률 </span>
          {formatMoveStat(resolveMoveStat(move.accuracy, pochampsActive))}
        </span>
        <span>
          <span className={s.metaLabel}>PP </span>
          {formatMoveStat(resolveMoveStat(move.pp, pochampsActive))}
        </span>
        {move.effectChance != null ? (
          <span>
            <span className={s.metaLabel}>풀죽음 </span>
            {formatMoveStat(resolveMoveStat(move.effectChance, pochampsActive))}
            %
          </span>
        ) : null}
      </p>
    </li>
  );
}

type MoveListProps = {
  moves: MoveDbEntry[];
  activeType: string | 'all';
  onTypeChange: (type: string | 'all') => void;
  activeDamageClass: MoveDamageClassFilter;
  onDamageClassChange: (value: MoveDamageClassFilter) => void;
  totalCount: number;
  catalogLoading?: boolean;
  catalogError?: string | null;
  pochampsOnly?: boolean;
  pokemonSearchPending?: boolean;
  showLearnablePokemon: boolean;
  onShowLearnablePokemonChange: (checked: boolean) => void;
  canShowLearnablePokemon: boolean;
  matchedMoveNames: string[];
  learnablePokemon: LearnablePokemon[];
  learnablePokemonLoading: boolean;
  learnablePokemonError: string | null;
  selectedPokemon: LearnablePokemon | null;
  onSelectPokemon: (pokemon: LearnablePokemon) => void;
  pokemonMoves: MoveDbEntry[];
  pokemonMovesLoading: boolean;
  pokemonMovesError: string | null;
  onMoveClick?: (move: MoveDbEntry) => void;
  onMoveSearch?: (move: MoveDbEntry) => void;
  /** 현재 검색 중인 기술 id (해당 기술의 '기술검색' 비활성) */
  activeSearchMoveId?: number | null;
  /** 현재 검색어 (한글명 일치 시 '기술검색' 비활성) */
  searchKeyword?: string;
};

export default function MoveList({
  moves,
  activeType,
  onTypeChange,
  activeDamageClass,
  onDamageClassChange,
  totalCount,
  catalogLoading = false,
  catalogError = null,
  pochampsOnly = false,
  pokemonSearchPending = false,
  showLearnablePokemon,
  onShowLearnablePokemonChange,
  canShowLearnablePokemon,
  matchedMoveNames,
  learnablePokemon,
  learnablePokemonLoading,
  learnablePokemonError,
  selectedPokemon,
  onSelectPokemon,
  pokemonMoves,
  pokemonMovesLoading,
  pokemonMovesError,
  onMoveClick,
  onMoveSearch,
  activeSearchMoveId = null,
  searchKeyword = '',
}: MoveListProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [pokemonMovesVisibleCount, setPokemonMovesVisibleCount] =
    useState(PAGE_SIZE);
  const [pokemonMovesType, setPokemonMovesType] = useState<string | 'all'>(
    'all',
  );
  const [pokemonMovesDamageClass, setPokemonMovesDamageClass] =
    useState<MoveDamageClassFilter>('all');
  const [sortKey, setSortKey] = useState<MoveSortKey>('name');
  const [sortDirection, setSortDirection] = useState<MoveSortDirection>('asc');
  const [learnableStatSortKey, setLearnableStatSortKey] =
    useState<LearnableStatSortKey | null>(null);
  const [learnableStatSortDir, setLearnableStatSortDir] =
    useState<LearnableStatSortDirection>('desc');
  const [learnableTypeFilter, setLearnableTypeFilter] = useState<string[]>([]);
  const [pokemonCatalog, setPokemonCatalog] = useState<Pokemon[]>(() =>
    getCachedPokemonList(),
  );
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pokemonMovesSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pokemonCatalog.length > 0) return;
    let cancelled = false;
    void fetchPokemonList()
      .then((list) => {
        if (!cancelled) setPokemonCatalog(list);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [pokemonCatalog.length]);

  const handleSortClick = (key: MoveSortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
    setVisibleCount(PAGE_SIZE);
  };

  const handleLearnableStatSortClick = (key: LearnableStatSortKey) => {
    if (learnableStatSortKey === key) {
      setLearnableStatSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setLearnableStatSortKey(key);
    setLearnableStatSortDir('desc');
  };

  const pokemonByNameKo = useMemo(() => {
    const map = new Map<string, Pokemon>();
    for (const pokemon of pokemonCatalog) {
      map.set(pokemon.nameKo, pokemon);
    }
    return map;
  }, [pokemonCatalog]);

  const learnableTypeOptions = useMemo(() => {
    const present = new Set<string>();
    for (const entry of learnablePokemon) {
      const types = pokemonByNameKo.get(entry.nameKo)?.types;
      if (!types) continue;
      for (const type of types) present.add(type);
    }
    return MOVE_TYPE_OPTIONS.map((opt) => opt.label).filter((type) =>
      present.has(type),
    );
  }, [learnablePokemon, pokemonByNameKo]);

  useEffect(() => {
    // 목록이 바뀌면 타입 전체 선택으로 초기화
    setLearnableTypeFilter(learnableTypeOptions);
  }, [learnablePokemon, learnableTypeOptions]);

  const learnableAllTypesSelected =
    learnableTypeOptions.length > 0 &&
    learnableTypeOptions.every((type) => learnableTypeFilter.includes(type));

  const sortedLearnablePokemon = useMemo(() => {
    const selected = new Set(learnableTypeFilter);
    const base =
      selected.size === 0
        ? []
        : learnablePokemon.filter((entry) => {
            const types = pokemonByNameKo.get(entry.nameKo)?.types;
            if (!types || types.length === 0) return false;
            return types.some((type) => selected.has(type));
          });

    if (!learnableStatSortKey) return base;

    const dirMult = learnableStatSortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      const ap = pokemonByNameKo.get(a.nameKo);
      const bp = pokemonByNameKo.get(b.nameKo);
      const av = ap ? Number(ap[learnableStatSortKey]) : Number.NaN;
      const bv = bp ? Number(bp[learnableStatSortKey]) : Number.NaN;
      const aMissing = !Number.isFinite(av);
      const bMissing = !Number.isFinite(bv);
      if (aMissing && bMissing) {
        return a.nameKo.localeCompare(b.nameKo, 'ko');
      }
      if (aMissing) return 1;
      if (bMissing) return -1;
      if (av !== bv) return (av - bv) * dirMult;
      return a.nameKo.localeCompare(b.nameKo, 'ko');
    });
  }, [
    learnablePokemon,
    learnableTypeFilter,
    learnableStatSortKey,
    learnableStatSortDir,
    pokemonByNameKo,
  ]);

  const handleLearnableTypeClick = (type: string) => {
    setLearnableTypeFilter((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  const handleLearnableTypeAllClick = () => {
    setLearnableTypeFilter(
      learnableAllTypesSelected ? [] : [...learnableTypeOptions],
    );
  };

  const sortedMoves = useMemo(
    () => sortMoves(moves, sortKey, sortDirection, pochampsOnly),
    [moves, sortKey, sortDirection, pochampsOnly],
  );

  const visibleMoves = useMemo(
    () => sortedMoves.slice(0, visibleCount),
    [sortedMoves, visibleCount],
  );

  const hasMore = visibleCount < sortedMoves.length;

  const filteredPokemonMoves = useMemo(
    () =>
      sortMoves(
        pokemonMoves.filter((move) => {
          if (pokemonMovesType !== 'all' && move.type !== pokemonMovesType) {
            return false;
          }
          if (
            pokemonMovesDamageClass !== 'all' &&
            move.damage_class !== pokemonMovesDamageClass
          ) {
            return false;
          }
          return true;
        }),
        sortKey,
        sortDirection,
        pochampsOnly,
      ),
    [
      pokemonMoves,
      pokemonMovesType,
      pokemonMovesDamageClass,
      sortKey,
      sortDirection,
      pochampsOnly,
    ],
  );

  const visiblePokemonMoves = useMemo(
    () => filteredPokemonMoves.slice(0, pokemonMovesVisibleCount),
    [filteredPokemonMoves, pokemonMovesVisibleCount],
  );

  const hasMorePokemonMoves =
    pokemonMovesVisibleCount < filteredPokemonMoves.length;

  const trimmedSearchKeyword = searchKeyword.trim();
  const isMoveSearchActive = (move: MoveDbEntry) =>
    (activeSearchMoveId != null && activeSearchMoveId === move.id) ||
    (trimmedSearchKeyword.length > 0 &&
      move.koreanName === trimmedSearchKeyword);

  const pokemonKey = selectedPokemon?.id ?? 'none';
  const [prevPokemonKey, setPrevPokemonKey] = useState(pokemonKey);
  if (prevPokemonKey !== pokemonKey) {
    setPrevPokemonKey(pokemonKey);
    setPokemonMovesVisibleCount(PAGE_SIZE);
    setPokemonMovesType('all');
    setPokemonMovesDamageClass('all');
  }

  const handlePokemonMovesTypeChange = (type: string | 'all') => {
    setPokemonMovesType(type);
    setPokemonMovesVisibleCount(PAGE_SIZE);
  };

  const handlePokemonMovesDamageClassChange = (
    value: MoveDamageClassFilter,
  ) => {
    setPokemonMovesDamageClass(value);
    setPokemonMovesVisibleCount(PAGE_SIZE);
  };

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, sortedMoves.length));
        }
      },
      { rootMargin: '240px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sortedMoves.length, hasMore]);

  useEffect(() => {
    const sentinel = pokemonMovesSentinelRef.current;
    if (!sentinel || !hasMorePokemonMoves) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPokemonMovesVisibleCount((prev) =>
            Math.min(prev + PAGE_SIZE, filteredPokemonMoves.length),
          );
        }
      },
      { rootMargin: '240px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredPokemonMoves.length, hasMorePokemonMoves]);

  return (
    <>
      <section className={s.filters}>
        <div className={s.filterGroup}>
          <span className={s.filterLabel}>타입</span>
          <div className={s.filterRow}>
            <FilterButton
              type="button"
              active={activeType === 'all'}
              onClick={() => onTypeChange('all')}
            >
              전체
            </FilterButton>
            {MOVE_TYPE_OPTIONS.map((opt) => (
              <FilterButton
                key={opt.value}
                type="button"
                active={activeType === opt.value}
                style={
                  activeType === opt.value
                    ? {
                      background: TYPE_COLOR[opt.label] ?? '#999',
                      borderColor: TYPE_COLOR[opt.label] ?? '#999',
                      color: '#fff',
                    }
                    : undefined
                }
                onClick={() => onTypeChange(opt.value)}
              >
                {opt.label}
              </FilterButton>
            ))}
          </div>
        </div>
        <div className="flex justify-between">
          <div className={s.filterGroup}>
            <span className={s.filterLabel}>분류</span>
            <div className={s.filterRow}>
              {MOVE_DAMAGE_CLASS_OPTIONS.map((opt) => (
                <FilterButton
                  key={opt.value}
                  type="button"
                  variant="small"
                  active={activeDamageClass === opt.value}
                  onClick={() => onDamageClassChange(opt.value)}
                >
                  {opt.label}
                </FilterButton>
              ))}
            </div>
          </div>
          <div className={s.filterGroup}>
            <span className={s.filterLabel}>정렬</span>
            <div className={s.filterRow}>
              {MOVE_SORT_OPTIONS.map((opt) => {
                const active = sortKey === opt.value;
                const arrow = active
                  ? sortDirection === 'asc'
                    ? ' ↑'
                    : ' ↓'
                  : '';
                return (
                  <FilterButton
                    key={opt.value}
                    type="button"
                    variant="small"
                    active={active}
                    onClick={() => handleSortClick(opt.value)}
                  >
                    {opt.label}
                    {arrow}
                  </FilterButton>
                );
              })}
            </div>
          </div>
        </div>

        {canShowLearnablePokemon ? (
          <label className={s.learnableCheck}>
            <input
              type="checkbox"
              checked={showLearnablePokemon}
              onChange={(e) => onShowLearnablePokemonChange(e.target.checked)}
            />
            <span>배울 수 있는 포켓몬</span>
          </label>
        ) : null}
      </section>

      {showLearnablePokemon && canShowLearnablePokemon ? (
        <section className={s.learnableSection}>
          <div className={s.learnableHeader}>
            <h3 className={s.learnableTitle}>
              배울 수 있는 포켓몬
              {pochampsOnly ? ' · 포챔스' : ''}
              {matchedMoveNames.length > 0
                ? ` · ${matchedMoveNames.join(', ')}`
                : ''}
            </h3>
            <div
              className={s.learnableSortRow}
              role="group"
              aria-label="종족값 정렬"
            >
              {LEARNABLE_STAT_SORT_OPTIONS.map(({ key, label }) => {
                const active = learnableStatSortKey === key;
                const arrow = learnableStatSortDir === 'asc' ? '↑' : '↓';
                return (
                  <button
                    key={key}
                    type="button"
                    className={`${s.learnableSortBtn} ${active ? s.learnableSortBtnActive : ''}`}
                    aria-pressed={active}
                    aria-label={`${label} ${active ? (learnableStatSortDir === 'asc' ? '오름차순' : '내림차순') : '정렬'}`}
                    onClick={() => handleLearnableStatSortClick(key)}
                  >
                    {label}
                    {active ? arrow : ''}
                  </button>
                );
              })}
            </div>
          </div>
          {learnablePokemonLoading ? (
            <p className={s.learnableEmpty}>포켓몬 목록을 불러오는 중…</p>
          ) : learnablePokemonError ? (
            <p className={s.learnableError}>{learnablePokemonError}</p>
          ) : learnablePokemon.length === 0 ? (
            <p className={s.learnableEmpty}>
              이 기술을 배울 수 있는 포켓몬이 없습니다.
            </p>
          ) : (
            <>
              {learnableTypeOptions.length > 0 ? (
                <div
                  className={s.learnableTypeRow}
                  role="group"
                  aria-label="배울 수 있는 포켓몬 타입 필터"
                >
                  <button
                    type="button"
                    className={`${s.learnableTypeBtn} ${s.learnableTypeBtnAll} ${learnableAllTypesSelected ? s.learnableTypeBtnActive : ''}`}
                    aria-pressed={learnableAllTypesSelected}
                    aria-label={
                      learnableAllTypesSelected
                        ? '타입 전체 해제'
                        : '타입 전체 선택'
                    }
                    onClick={handleLearnableTypeAllClick}
                  >
                    {learnableAllTypesSelected ? '전체' : '전체'}
                  </button>
                  {learnableTypeOptions.map((type) => {
                    const active = learnableTypeFilter.includes(type);
                    const color = TYPE_COLOR[type] ?? '#999';
                    return (
                      <button
                        key={type}
                        type="button"
                        className={`${s.learnableTypeBtn} ${active ? s.learnableTypeBtnActive : ''}`}
                        aria-pressed={active}
                        style={
                          active
                            ? {
                                background: color,
                                borderColor: color,
                                color: '#fff',
                              }
                            : {
                                borderColor: color,
                                color,
                              }
                        }
                        onClick={() => handleLearnableTypeClick(type)}
                      >
                        {type}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <p className={s.learnableCount}>
                {sortedLearnablePokemon.length.toLocaleString()}마리
                {learnableTypeFilter.length > 0 &&
                !learnableAllTypesSelected
                  ? ` · ${learnableTypeFilter.join(' / ')}`
                  : ''}
              </p>
              <ul className={s.learnableList}>
                {sortedLearnablePokemon.map((p) => {
                  const types = pokemonByNameKo.get(p.nameKo)?.types;
                  const typeStyle = getLearnableTypeStyle(types);
                  const isActive = selectedPokemon?.id === p.id;
                  const typeTitle =
                    types && types.length > 0 ? types.join(' / ') : undefined;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={`${s.learnableItem} ${typeStyle ? s.learnableItemTyped : ''} ${isActive ? s.learnableItemActive : ''}`}
                        style={typeStyle}
                        title={typeTitle}
                        onClick={() => onSelectPokemon(p)}
                      >
                        {p.nameKo}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      ) : null}

      <p className={s.resultCount}>
        {moves.length.toLocaleString()}개 / {totalCount.toLocaleString()}개
        {pochampsOnly ? ' · 포챔스 기술' : ''}
      </p>

      {catalogLoading ? (
        <p className={s.empty}>포챔스 기술 목록을 불러오는 중…</p>
      ) : catalogError ? (
        <p className={s.learnableError}>{catalogError}</p>
      ) : pokemonSearchPending ? (
        <p className={s.empty}>포켓몬 기술을 불러오는 중…</p>
      ) : moves.length === 0 ? (
        <p className={s.empty}>조건에 맞는 기술이 없습니다.</p>
      ) : (
        <ul className={s.list}>
          {visibleMoves.map((move) => (
            <MoveRow
              key={move.id}
              move={move}
              onMoveClick={onMoveClick}
              onMoveSearch={onMoveSearch}
              searchDisabled={isMoveSearchActive(move)}
              pochampsActive={pochampsOnly}
            />
          ))}
        </ul>
      )}
      {!catalogLoading && !catalogError && hasMore ? (
        <div ref={sentinelRef} className={s.sentinel} aria-hidden />
      ) : null}

      {selectedPokemon ? (
        <section className={s.pokemonMovesSection}>
          <h3 className={s.pokemonMovesTitle}>
            {selectedPokemon.nameKo} · 배울 수 있는 기술 &nbsp;
            {pochampsOnly ? ' · 포챔스' : ''}
            <a
              href={`https://pokemon.fandom.com/ko/wiki/${encodeURIComponent(getNamuWikiNameKo(selectedPokemon.nameKo))}_(포켓몬)#배우는_기술`}
              target="_blank"
              rel="noopener noreferrer"
              className="skillBtn"
            >
              팬덤위키 기술
            </a>
          </h3>
          {pokemonMovesLoading ? (
            <p className={s.empty}>기술 목록을 불러오는 중…</p>
          ) : pokemonMovesError ? (
            <p className={s.learnableError}>{pokemonMovesError}</p>
          ) : pokemonMoves.length === 0 ? (
            <p className={s.empty}>배울 수 있는 기술이 없습니다.</p>
          ) : (
            <>
              <div className={s.filters}>
                <div className={s.filterGroup}>
                  <span className={s.filterLabel}>타입</span>
                  <div className={s.filterRow}>
                    <FilterButton
                      type="button"
                      active={pokemonMovesType === 'all'}
                      onClick={() => handlePokemonMovesTypeChange('all')}
                    >
                      전체
                    </FilterButton>
                    {MOVE_TYPE_OPTIONS.map((opt) => (
                      <FilterButton
                        key={opt.value}
                        type="button"
                        active={pokemonMovesType === opt.value}
                        style={
                          pokemonMovesType === opt.value
                            ? {
                              background: TYPE_COLOR[opt.label] ?? '#999',
                              borderColor: TYPE_COLOR[opt.label] ?? '#999',
                              color: '#fff',
                            }
                            : undefined
                        }
                        onClick={() => handlePokemonMovesTypeChange(opt.value)}
                      >
                        {opt.label}
                      </FilterButton>
                    ))}
                  </div>
                </div>
                <div className={s.filterGroup}>
                  <span className={s.filterLabel}>분류</span>
                  <div className={s.filterRow}>
                    {MOVE_DAMAGE_CLASS_OPTIONS.map((opt) => (
                      <FilterButton
                        key={opt.value}
                        type="button"
                        active={pokemonMovesDamageClass === opt.value}
                        onClick={() =>
                          handlePokemonMovesDamageClassChange(opt.value)
                        }
                      >
                        {opt.label}
                      </FilterButton>
                    ))}
                  </div>
                </div>
              </div>
              <br />
              <p className={s.resultCount}>
                {filteredPokemonMoves.length.toLocaleString()}개 /{' '}
                {pokemonMoves.length.toLocaleString()}개
              </p>
              {filteredPokemonMoves.length === 0 ? (
                <p className={s.empty}>조건에 맞는 기술이 없습니다.</p>
              ) : (
                <ul className={s.list}>
                  {visiblePokemonMoves.map((move) => (
                    <MoveRow
                      key={move.id}
                      move={move}
                      onMoveClick={onMoveClick}
                      onMoveSearch={onMoveSearch}
                      searchDisabled={isMoveSearchActive(move)}
                      pochampsActive={pochampsOnly}
                    />
                  ))}
                </ul>
              )}
              {hasMorePokemonMoves ? (
                <div
                  ref={pokemonMovesSentinelRef}
                  className={s.sentinel}
                  aria-hidden
                />
              ) : null}
            </>
          )}
        </section>
      ) : null}
    </>
  );
}
