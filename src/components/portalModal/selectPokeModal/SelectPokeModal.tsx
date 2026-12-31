'use client';

import ModalFrame from '@/components/portalModal/ModalFrame';
import PokemonRow from '@/components/pokemonRow/PokemonRow';
import { TYPE_COLOR } from '@/constants/pokemonTypeColor';
import { typeTranslation } from '@/constants/pokemonType';
import type { Pokemon } from '@/store/PokemonStore';
import { useTypeCalcStore, type TypeCalcMode } from '@/store/TypeCalcStore';
import { GiCheckedShield, GiCrossedSwords } from 'react-icons/gi';
import {
  fetchPokemonList,
  getCachedPokemonList,
  getPokemonByNameKo,
} from '@/store/PokemonStore';
import type { MoveDbEntry } from '@/types/move';
import { getAbilitySummary } from '@/utils/abilitySearch';
import {
  getLearnableMovesFromLocalFiles,
  getLearnersFromLocalFiles,
  getLocalLearnsetOverlay,
  mergePochampsLearnset,
} from '@/utils/localPokemonMoves';
import {
  getMoveStatsTitle,
  getMoveTypeKo,
  sortMoves,
} from '@/utils/moveDisplay';
import { ALL_MOVES } from '@/utils/movesIndex';
import {
  type MoveSortDirection,
  type MoveSortKey,
} from '@/constants/moveFilters';
import {
  filterMovesByPochampsNames,
  resolvePochampsStorageSlug,
} from '@/utils/pochampsMoves';
import {
  BASE_STAT_KEYS,
  BASE_STAT_LABEL,
  BASE_STAT_MAX,
  BASE_STAT_MIN,
  type BaseStatKey,
} from '@/utils/pokemonBaseStats';
import { getPokemonStaticImage } from '@/utils/pokemonDisplay';
import { getNamuWikiNameKo } from '@/utils/pokemonName';
import { ensureStringArray } from '@/utils/pokemonNormalize';
import { applyPokemonListFilters } from '@/utils/pokemonListFilter';
import { usePokemonPickStore } from '@/store/PokemonPickStore';
import { usePochampsStore } from '@/store/PochampsStore';
import { useTeamModalStore } from '@/store/TeamModalStore';
import {
  pickPokemonListFilterOptions,
  usePokemonListFilterStore,
} from '@/store/PokemonListFilterStore';
import { useShallow } from 'zustand/react/shallow';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import s from './selectPokeModal.module.scss';

/** TypeCalcModal ↔ SelectPokeModal 순환 import 방지 */
const TypeCalcModal = dynamic(
  () => import('@/components/portalModal/typeCalcModal/TypeCalcModal'),
  { ssr: false },
);

const STAT_BAR_COLORS: Record<(typeof BASE_STAT_KEYS)[number], string> = {
  H: '#e02e2f',
  A: '#f67f08',
  B: '#efb906',
  C: '#419c2c',
  D: '#2c7de5',
  S: '#e771e7',
};

/** 한글 타입명 → 타입 계산기 스토어가 사용하는 영문 타입 키 */
const KO_TO_EN_TYPE: Record<string, string> = Object.fromEntries(
  Object.entries(typeTranslation).map(([en, ko]) => [ko, en]),
);

const MOVE_SORT_LABELS: { key: MoveSortKey; label: string }[] = [
  { key: 'name', label: '기술명' },
  { key: 'power', label: '위력' },
  { key: 'type', label: '타입' },
];

const DEFAULT_SORT_DIRS: Record<MoveSortKey, MoveSortDirection> = {
  name: 'asc',
  power: 'desc',
  type: 'desc',
};

type PanelView = 'detail' | 'list';
type PokemonSortKey = 'name' | 'type';
type PokemonSortDirection = 'asc' | 'desc';

type ListFilter =
  | { kind: 'stat'; key: BaseStatKey; value: number; label: string }
  | { kind: 'ability'; name: string }
  | { kind: 'move'; move: MoveDbEntry };

const POKEMON_SORT_LABELS: { key: PokemonSortKey; label: string }[] = [
  { key: 'name', label: '이름' },
  { key: 'type', label: '타입' },
];

const DEFAULT_POKEMON_SORT_DIRS: Record<PokemonSortKey, PokemonSortDirection> = {
  name: 'asc',
  type: 'desc',
};

type SelectPokeModalProps = {
  pokemon: Pokemon;
  setOnModal: React.Dispatch<React.SetStateAction<boolean>>;
};

type EvolutionTarget = {
  nameKo: string;
  pokemon: Pokemon | null;
};

function enrichPokemon(entry: Pokemon, list: Pokemon[]): Pokemon {
  return (
    list.find((item) => item.id === entry.id) ??
    list.find((item) => item.name === entry.name) ??
    entry
  );
}

function resolveEvolutionPokemon(nameKo: string, list: Pokemon[]): Pokemon | undefined {
  return getPokemonByNameKo(nameKo) ?? list.find((entry) => entry.nameKo === nameKo);
}

/** note 기준 분류 라벨. 일반 포켓몬은 null → 세대만 표시 */
function getPokemonClassificationLabel(note: string): string | null {
  const value = note.trim();
  if (!value) return null;
  if (value.includes('초전설')) return '초전설';
  if (value.includes('준전설')) return '준전설';
  if (value.includes('환상')) return '환상';
  if (value.includes('전설')) return '전설';
  return null;
}

/** tag 기준 패러독스 여부 (예: 패러독스 - 과거) */
function isParadoxTag(tag: string): boolean {
  return tag.includes('패러독스');
}

/** tag 기준 울트라비스트 여부 (예: 울트라비스트 - 썬 · 문) */
function isUltraBeastTag(tag: string): boolean {
  return tag.includes('울트라비스트');
}

function comparePokemonSort(
  a: Pokemon,
  b: Pokemon,
  key: PokemonSortKey,
  direction: PokemonSortDirection,
): number {
  const dir = direction === 'asc' ? 1 : -1;
  if (key === 'name') {
    const byName = a.nameKo.localeCompare(b.nameKo, 'ko') * dir;
    if (byName !== 0) return byName;
    return a.number - b.number;
  }
  const typeA = a.types.join(' ');
  const typeB = b.types.join(' ');
  const byType = typeA.localeCompare(typeB, 'ko') * dir;
  if (byType !== 0) return byType;
  return a.nameKo.localeCompare(b.nameKo, 'ko');
}

function getListFilterTitle(filter: ListFilter): string {
  if (filter.kind === 'stat') {
    return filter.label;
  }
  if (filter.kind === 'ability') {
    return `특성 · ${filter.name}`;
  }
  return `기술 · ${filter.move.koreanName}`;
}

function isSamePokemon(a: Pokemon, b: Pokemon): boolean {
  return a.id === b.id || a.name === b.name;
}

/** 로컬 JSON 누락 시에만 PokeAPI로 보강 */
async function fetchLearnsetFromPokeApi(
  englishName: string,
): Promise<MoveDbEntry[]> {
  const slug = englishName.trim().toLowerCase();
  if (!slug) return [];

  const res = await fetch(
    `https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(slug)}`,
  );
  if (!res.ok) return [];

  const data = (await res.json()) as {
    moves?: { move: { name: string } }[];
  };
  const keys = new Set(
    (data.moves ?? []).map((entry) => entry.move.name.toLowerCase()),
  );
  if (keys.size === 0) return [];

  return ALL_MOVES.filter((move) =>
    keys.has(move.englishName.toLowerCase()),
  ).sort((a, b) => a.id - b.id);
}

const SelectPokeModal = ({ pokemon, setOnModal }: SelectPokeModalProps) => {
  const [activePokemon, setActivePokemon] = useState(pokemon);
  const [initialPokemon, setInitialPokemon] = useState(pokemon);
  const [prevPokemonProp, setPrevPokemonProp] = useState(pokemon);
  const [pokemonList, setPokemonList] = useState<Pokemon[]>(() =>
    getCachedPokemonList(),
  );
  const pokemonListRef = React.useRef(pokemonList);
  const [moves, setMoves] = useState<MoveDbEntry[]>([]);
  const [movesLoading, setMovesLoading] = useState(true);
  const [movesError, setMovesError] = useState<string | null>(null);
  const [typeCalcOpen, setTypeCalcOpen] = useState(false);
  const [prevMovesPokemonKey, setPrevMovesPokemonKey] = useState<string | null>(
    null,
  );
  const [moveSortKey, setMoveSortKey] = useState<MoveSortKey>('name');
  const [moveSortDirs, setMoveSortDirs] =
    useState<Record<MoveSortKey, MoveSortDirection>>(DEFAULT_SORT_DIRS);

  const [panel, setPanel] = useState<PanelView>('detail');
  const [listFilter, setListFilter] = useState<ListFilter | null>(null);
  /** 종족값 목록을 연 시점의 포켓몬(비교용 상단 고정) */
  const [listOriginPokemon, setListOriginPokemon] = useState<Pokemon | null>(
    null,
  );
  const [moveLearners, setMoveLearners] = useState<Pokemon[] | null>(null);
  const [moveLearnersLoading, setMoveLearnersLoading] = useState(false);
  const [moveLearnersError, setMoveLearnersError] = useState<string | null>(
    null,
  );
  const moveLearnersCacheRef = React.useRef<
    Record<string, { pokemon: Pokemon[]; error: string | null }>
  >({});
  const movesCacheRef = React.useRef<
    Record<string, { moves: MoveDbEntry[]; error: string | null }>
  >({});
  const [pokemonSortKey, setPokemonSortKey] = useState<PokemonSortKey>('name');
  const [pokemonSortDirs, setPokemonSortDirs] = useState(
    DEFAULT_POKEMON_SORT_DIRS,
  );

  const setTypeCalcMode = useTypeCalcStore((state) => state.setMode);
  const setAttackSelected = useTypeCalcStore((state) => state.setAttackSelected);
  const setDefenseSelected = useTypeCalcStore((state) => state.setDefenseSelected);
  const setPendingPokemon = usePokemonPickStore((state) => state.setPendingPokemon);
  const setTeamModalOpen = useTeamModalStore((state) => state.setIsOpen);
  const pochampsEnabled = usePochampsStore((state) => state.enabled);
  const pochampsHydrated = usePochampsStore((state) => state.hasHydrated);
  const pochampsActive = pochampsHydrated && pochampsEnabled;
  const listFilters = usePokemonListFilterStore(
    useShallow(pickPokemonListFilterOptions),
  );

  const movesPokemonKey = `${activePokemon.id}:${activePokemon.nameKo}:${pochampsActive}`;
  const showList = panel === 'list' && listFilter != null;
  // 목록에서 정보보기로 상세에 오면 Q/E로 다시 목록 복귀
  const canReturnToList = !showList && listFilter != null;
  const eActive = canReturnToList;
  const qActive = showList || canReturnToList;

  if (prevPokemonProp !== pokemon) {
    const next = enrichPokemon(pokemon, pokemonList);
    setPrevPokemonProp(pokemon);
    setInitialPokemon(next);
    setActivePokemon(next);
    setMovesLoading(true);
    setMovesError(null);
    setPanel('detail');
    setListFilter(null);
    setListOriginPokemon(null);
    setMoveLearners(null);
    setMoveLearnersError(null);
  }

  if (prevMovesPokemonKey !== movesPokemonKey) {
    setPrevMovesPokemonKey(movesPokemonKey);
    const cachedMoves = movesCacheRef.current[movesPokemonKey];
    if (cachedMoves) {
      setMoves(cachedMoves.moves);
      setMovesError(cachedMoves.error);
      setMovesLoading(false);
    } else if (prevMovesPokemonKey !== null) {
      setMovesLoading(true);
      setMovesError(null);
    }
  }

  useEffect(() => {
    pokemonListRef.current = pokemonList;
  }, [pokemonList]);

  useEffect(() => {
    let cancelled = false;

    fetchPokemonList(true)
      .then((list) => {
        if (cancelled) return;
        setPokemonList(list);
        setActivePokemon((current) => enrichPokemon(current, list));
        setInitialPokemon((current) => enrichPokemon(current, list));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [pokemon.id, pokemon.name]);

  const isMegaEvolution =
    activePokemon.name.includes('-mega') ||
    activePokemon.nameKo.startsWith('메가 ');

  const megaBaseName = isMegaEvolution
    ? pokemonList.find((entry) =>
        ensureStringArray(entry.nextEvolutions).includes(activePokemon.nameKo),
      )?.nameKo ?? null
    : null;

  const prevEvolutionNames = megaBaseName
    ? [megaBaseName]
    : ensureStringArray(activePokemon.prevEvolutions);
  const nextEvolutionNames = ensureStringArray(activePokemon.nextEvolutions);

  const prevEvolutionTargets = useMemo((): EvolutionTarget[] => {
    return prevEvolutionNames.map((nameKo) => ({
      nameKo,
      pokemon: resolveEvolutionPokemon(nameKo, pokemonList) ?? null,
    }));
  }, [prevEvolutionNames, pokemonList]);

  const nextEvolutionTargets = useMemo((): EvolutionTarget[] => {
    return nextEvolutionNames.map((nameKo) => ({
      nameKo,
      pokemon: resolveEvolutionPokemon(nameKo, pokemonList) ?? null,
    }));
  }, [nextEvolutionNames, pokemonList]);

  const handleEvolutionSelect = useCallback((target: Pokemon | null) => {
    if (!target) return;
    setActivePokemon(target);
    setMovesLoading(true);
    setMovesError(null);
    setPanel('detail');
    setListFilter(null);
    setListOriginPokemon(null);
    setMoveLearners(null);
    setMoveLearnersError(null);
  }, []);

  const openList = useCallback(
    (filter: ListFilter, origin: Pokemon | null = null) => {
      setListFilter(filter);
      setListOriginPokemon(
        filter.kind === 'stat' && origin
          ? enrichPokemon(origin, pokemonListRef.current)
          : null,
      );
      setPanel('list');

      if (filter.kind === 'move') {
        const cacheKey = `${filter.move.id}|${pochampsActive ? 'pochams' : 'standard'}`;
        const cached = moveLearnersCacheRef.current[cacheKey];
        if (cached) {
          setMoveLearners(cached.pokemon);
          setMoveLearnersError(cached.error);
          setMoveLearnersLoading(false);
        } else {
          setMoveLearners(null);
          setMoveLearnersError(null);
          setMoveLearnersLoading(true);
        }
        return;
      }

      setMoveLearners(null);
      setMoveLearnersError(null);
      setMoveLearnersLoading(false);
    },
    [pochampsActive],
  );

  const handleStatSelect = useCallback(
    (key: BaseStatKey) => {
      openList(
        {
          kind: 'stat',
          key,
          value: Number(activePokemon[key]),
          label: BASE_STAT_LABEL[key],
        },
        activePokemon,
      );
    },
    [activePokemon, openList],
  );

  const handleStatFilterValueChange = useCallback((delta: number) => {
    setListFilter((prev) => {
      if (!prev || prev.kind !== 'stat') return prev;
      const nextValue = Math.min(
        BASE_STAT_MAX,
        Math.max(BASE_STAT_MIN, prev.value + delta),
      );
      if (nextValue === prev.value) return prev;
      return { ...prev, value: nextValue };
    });
  }, []);

  const handleAbilitySelect = useCallback(
    (name: string) => {
      openList({ kind: 'ability', name });
    },
    [openList],
  );

  const handleMoveSelect = useCallback(
    (move: MoveDbEntry) => {
      openList({ kind: 'move', move });
    },
    [openList],
  );

  const goList = useCallback(() => {
    if (!listFilter) return;
    setPanel('list');
  }, [listFilter]);

  const goDetail = useCallback(() => {
    if (!showList) return;
    setPanel('detail');
  }, [showList]);

  const handleViewInfoFromList = useCallback((entry: Pokemon) => {
    setActivePokemon(enrichPokemon(entry, pokemonListRef.current));
    setMovesLoading(true);
    setMovesError(null);
    setPanel('detail');
  }, []);

  const handleBackToInitial = useCallback(() => {
    const target = enrichPokemon(initialPokemon, pokemonListRef.current);
    setActivePokemon(target);
    setMovesLoading(true);
    setMovesError(null);
    setPanel('detail');
    setListFilter(null);
    setListOriginPokemon(null);
    setMoveLearners(null);
    setMoveLearnersError(null);
  }, [initialPokemon]);

  const handleQ = useCallback(() => {
    if (showList) {
      goDetail();
      return;
    }
    if (canReturnToList) {
      goList();
    }
  }, [showList, canReturnToList, goDetail, goList]);

  useEffect(() => {
    if (typeCalcOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'e' && eActive) {
        event.preventDefault();
        goList();
      } else if (key === 'q' && qActive) {
        event.preventDefault();
        handleQ();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [typeCalcOpen, eActive, qActive, goList, handleQ]);

  useEffect(() => {
    if (!showList || listFilter?.kind !== 'move') return;

    const move = listFilter.move;
    const cacheKey = `${move.id}|${pochampsActive ? 'pochams' : 'standard'}`;
    const cached = moveLearnersCacheRef.current[cacheKey];
    if (cached) {
      setMoveLearners(cached.pokemon);
      setMoveLearnersError(cached.error);
      setMoveLearnersLoading(false);
      return;
    }

    let cancelled = false;
    setMoveLearnersLoading(true);
    setMoveLearnersError(null);

    const run = async () => {
      try {
        const learnsetMode = pochampsActive ? 'pochams' : 'standard';
        const res = await fetch(
          `/api/moves?moveIds=${encodeURIComponent(String(move.id))}&learnsetMode=${learnsetMode}`,
          { cache: 'no-store' },
        );
        const body = (await res.json()) as {
          pokemon?: Array<{ id: number; number: number; nameKo: string }>;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error ?? `조회 실패 (${res.status})`);
        }

        let learners = body.pokemon ?? [];
        if (learners.length === 0) {
          learners = await getLearnersFromLocalFiles([move.id], {
            pochampsActive,
          });
        }

        if (cancelled) return;
        const byNameKo = new Map(
          pokemonListRef.current.map((entry) => [entry.nameKo, entry]),
        );
        const resolved = learners
          .map((row) => byNameKo.get(row.nameKo))
          .filter((entry): entry is Pokemon => entry != null);
        moveLearnersCacheRef.current[cacheKey] = {
          pokemon: resolved,
          error: null,
        };
        setMoveLearners(resolved);
        setMoveLearnersError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : '배울 수 있는 포켓몬을 불러오지 못했습니다.';
        moveLearnersCacheRef.current[cacheKey] = {
          pokemon: [],
          error: message,
        };
        setMoveLearners([]);
        setMoveLearnersError(message);
      } finally {
        if (!cancelled) setMoveLearnersLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [showList, listFilter, pochampsActive]);

  const matchedPokemon = useMemo(() => {
    if (!listFilter) return [];

    let list: Pokemon[] = [];
    if (listFilter.kind === 'stat') {
      list = pokemonList.filter(
        (entry) => Number(entry[listFilter.key]) === listFilter.value,
      );
    } else if (listFilter.kind === 'ability') {
      list = pokemonList.filter((entry) => {
        const regular = ensureStringArray(entry.ability);
        const hidden = ensureStringArray(entry.s_ability);
        return (
          regular.includes(listFilter.name) || hidden.includes(listFilter.name)
        );
      });
    } else {
      list = moveLearners ?? [];
    }

    const sorted = applyPokemonListFilters(list, listFilters).sort((a, b) =>
      comparePokemonSort(a, b, pokemonSortKey, pokemonSortDirs[pokemonSortKey]),
    );

    if (listFilter.kind !== 'stat' || !listOriginPokemon) {
      return sorted;
    }

    const origin = enrichPokemon(listOriginPokemon, pokemonList);
    const rest = sorted.filter((entry) => !isSamePokemon(entry, origin));
    return [origin, ...rest];
  }, [
    listFilter,
    listOriginPokemon,
    pokemonList,
    moveLearners,
    listFilters,
    pokemonSortKey,
    pokemonSortDirs,
  ]);

  const matchedCount = useMemo(() => {
    if (!listFilter) return 0;
    if (listFilter.kind !== 'stat' || !listOriginPokemon) {
      return matchedPokemon.length;
    }
    return matchedPokemon.filter(
      (entry) =>
        !isSamePokemon(entry, listOriginPokemon) ||
        Number(entry[listFilter.key]) === listFilter.value,
    ).length;
  }, [listFilter, listOriginPokemon, matchedPokemon]);

  const handlePokemonSortClick = useCallback((key: PokemonSortKey) => {
    if (pokemonSortKey === key) {
      setPokemonSortDirs((prev) => ({
        ...prev,
        [key]: prev[key] === 'asc' ? 'desc' : 'asc',
      }));
      return;
    }
    setPokemonSortKey(key);
  }, [pokemonSortKey]);

  const handleOpenTypeCalc = useCallback(
    (mode: TypeCalcMode) => {
      const englishTypes = ensureStringArray(activePokemon.types)
        .map((ko) => KO_TO_EN_TYPE[ko])
        .filter((type): type is string => Boolean(type));

      setTypeCalcMode(mode);
      if (mode === 'attack') {
        setAttackSelected(englishTypes);
      } else {
        setDefenseSelected(englishTypes);
      }
      setTypeCalcOpen(true);
    },
    [activePokemon.types, setTypeCalcMode, setAttackSelected, setDefenseSelected],
  );

  const handleAddToTeam = useCallback(() => {
    setPendingPokemon(activePokemon);
    setTeamModalOpen(true);
  }, [activePokemon, setPendingPokemon, setTeamModalOpen]);

  const handleListAddToTeam = useCallback(
    (entry: Pokemon) => {
      setPendingPokemon(entry);
      setTeamModalOpen(true);
    },
    [setPendingPokemon, setTeamModalOpen],
  );

  const handleMoveSortClick = useCallback((key: MoveSortKey) => {
    if (moveSortKey === key) {
      setMoveSortDirs((prev) => ({
        ...prev,
        [key]: prev[key] === 'asc' ? 'desc' : 'asc',
      }));
      return;
    }
    setMoveSortKey(key);
  }, [moveSortKey]);

  const sortedMoves = useMemo(
    () => sortMoves(moves, moveSortKey, moveSortDirs[moveSortKey], pochampsActive),
    [moves, moveSortKey, moveSortDirs, pochampsActive],
  );

  const imageUrl = getPokemonStaticImage(activePokemon.images);
  const regularAbilities = ensureStringArray(activePokemon.ability);
  const hiddenAbilities = ensureStringArray(activePokemon.s_ability);
  const classificationLabel = getPokemonClassificationLabel(activePokemon.note);
  const showParadoxTag = isParadoxTag(activePokemon.tag);
  const showUltraBeastTag = isUltraBeastTag(activePokemon.tag);
  const showEvolutionNav =
    prevEvolutionNames.length > 0 || nextEvolutionNames.length > 0;
  const selectedStatKey =
    listFilter?.kind === 'stat' ? listFilter.key : null;
  const selectedAbilityName =
    listFilter?.kind === 'ability' ? listFilter.name : null;
  const selectedMoveId =
    listFilter?.kind === 'move' ? listFilter.move.id : null;

  useEffect(() => {
    const cacheKey = movesPokemonKey;
    const cached = movesCacheRef.current[cacheKey];
    if (cached) {
      setMoves(cached.moves);
      setMovesError(cached.error);
      setMovesLoading(false);
      return;
    }

    let cancelled = false;

    const loadMoves = async () => {
      const pokemonKey = {
        id: activePokemon.id,
        number: activePokemon.number,
        nameKo: activePokemon.nameKo,
      };

      if (pochampsActive) {
        const slug = resolvePochampsStorageSlug(activePokemon.name);
        const [overlay, res] = await Promise.all([
          getLocalLearnsetOverlay(pokemonKey),
          fetch(
            `/api/pokemon-meta/pokemon-moves?slug=${encodeURIComponent(slug)}`,
            { cache: 'no-store' },
          ),
        ]);
        const body = (await res.json()) as {
          names?: string[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error ?? `조회 실패 (${res.status})`);
        }
        if (cancelled) return;
        const storageMoves = filterMovesByPochampsNames(
          ALL_MOVES,
          body.names ?? [],
        );
        const merged = mergePochampsLearnset(storageMoves, overlay);
        movesCacheRef.current[cacheKey] = { moves: merged, error: null };
        setMoves(merged);
        return;
      }

      const localMoves = await getLearnableMovesFromLocalFiles(pokemonKey, {
        pochampsActive: false,
      });
      if (cancelled) return;

      if (localMoves.length > 0) {
        movesCacheRef.current[cacheKey] = { moves: localMoves, error: null };
        setMoves(localMoves);
        return;
      }

      const pokeApiMoves = await fetchLearnsetFromPokeApi(activePokemon.name);
      if (cancelled) return;
      if (pokeApiMoves.length === 0) {
        throw new Error('배울 수 있는 기술을 찾지 못했습니다.');
      }
      movesCacheRef.current[cacheKey] = { moves: pokeApiMoves, error: null };
      setMoves(pokeApiMoves);
    };

    loadMoves()
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : '기술 목록을 불러오지 못했습니다.';
        movesCacheRef.current[cacheKey] = { moves: [], error: message };
        setMoves([]);
        setMovesError(message);
      })
      .finally(() => {
        if (!cancelled) setMovesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    movesPokemonKey,
    activePokemon.id,
    activePokemon.name,
    activePokemon.nameKo,
    activePokemon.number,
    pochampsActive,
  ]);

  return (
    <>
      <ModalFrame
        setOnModal={setOnModal}
        isDim
        onClose
        dimClick
        className={s.modal}
      >
        <button
          type="button"
          className={`${s.arrow} ${s.leftArrow} ${qActive ? s.arrowActive : ''}`}
          disabled={!qActive}
          aria-label={canReturnToList ? '목록으로' : '상세 화면으로'}
          onClick={handleQ}
        >
          Q
        </button>

        <div className={s.viewport}>
          <div className={`${s.slider} ${showList ? s.sliderList : ''}`}>
            <div className={s.panel}>
              <div className={s.content}>
                <div className={s.header}>
                  <div className={s.imageWrap}>
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={activePokemon.nameKo}
                        width={96}
                        height={96}
                        className={s.image}
                      />
                    ) : null}
                  </div>
                  <div className={s.headerMeta}>
                    <p className={s.number}>#{activePokemon.number}</p>
                    <h2 className={s.name}>{activePokemon.nameKo}</h2>
                    <div className={s.types}>
                      <span>
                        {ensureStringArray(activePokemon.types).map((type) => (
                          <span
                            key={type}
                            className={s.typeBadge}
                            style={{ background: TYPE_COLOR[type] ?? '#999' }}
                          >
                            {type}
                          </span>
                        ))}
                      </span>
                      <div className={s.metaTags} aria-label="포켓몬 분류">
                        {activePokemon.generation > 0 ? (
                          <span className={s.metaTag}>
                            {activePokemon.generation}세대
                          </span>
                        ) : null}
                        {classificationLabel ? (
                          <span
                            className={`${s.metaTag} ${
                              classificationLabel === '환상'
                                ? s.metaTagMythical
                                : s.metaTagLegendary
                            }`}
                          >
                            {classificationLabel}
                          </span>
                        ) : null}
                        {showUltraBeastTag ? (
                          <span
                            className={`${s.metaTag} ${s.metaTagUltraBeast}`}
                          >
                            울트라비스트
                          </span>
                        ) : null}
                        {showParadoxTag ? (
                          <span className={`${s.metaTag} ${s.metaTagParadox}`}>
                            패러독스
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className={s.typeCalc}>
                      <span>
                        <button
                          type="button"
                          onClick={handleAddToTeam}
                          className={s.btn}
                        >
                          팀에 추가
                        </button>
                        <a
                          href={`https://namu.wiki/w/${encodeURIComponent(getNamuWikiNameKo(activePokemon.nameKo))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={s.a}
                        >
                          나무위키
                        </a>
                        <a
                          href={`https://pokemon.fandom.com/ko/wiki/${encodeURIComponent(getNamuWikiNameKo(activePokemon.nameKo))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="skillBtn"
                        >
                          팬덤위키
                        </a>
                      </span>
                      <button
                        type="button"
                        className={`${s.typeCalcBtn} ${s.typeCalcAttack}`}
                        onClick={() => handleOpenTypeCalc('attack')}
                        title="공격 상성 계산"
                        aria-label="공격 상성 계산"
                      >
                        <GiCrossedSwords />
                      </button>
                      <button
                        type="button"
                        className={`${s.typeCalcBtn} ${s.typeCalcDefense}`}
                        onClick={() => handleOpenTypeCalc('defense')}
                        title="방어 상성 계산"
                        aria-label="방어 상성 계산"
                      >
                        <GiCheckedShield />
                      </button>
                    </span>
                  </div>
                </div>
                <div className={s.mHeader}>
                  <button type="button" onClick={handleAddToTeam} className={s.btn}>
                    팀에 추가
                  </button>
                  <a
                    href={`https://namu.wiki/w/${encodeURIComponent(getNamuWikiNameKo(activePokemon.nameKo))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={s.a}
                  >
                    나무위키
                  </a>
                  <a
                    href={`https://pokemon.fandom.com/ko/wiki/${encodeURIComponent(getNamuWikiNameKo(activePokemon.nameKo))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="skillBtn"
                  >
                    팬덤위키
                  </a>
                </div>

                <section>
                  <h3 className={s.sectionTitle}>
                    종족값
                    <p>클릭 시 같은 값 포켓몬 목록</p>
                  </h3>
                  <div className={s.statGrid}>
                    {BASE_STAT_KEYS.map((key) => {
                      const selected = selectedStatKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`${s.statRow} ${selected ? s.statRowSelected : ''}`}
                          onClick={() => handleStatSelect(key)}
                          aria-pressed={selected}
                        >
                          <span className={s.statLabel}>{BASE_STAT_LABEL[key]}</span>
                          <span className={s.statValue}>{activePokemon[key]}</span>
                          <div className={s.statBarTrack}>
                            <div
                              className={s.statBarFill}
                              style={{
                                width: `${(activePokemon[key] / BASE_STAT_MAX) * 100}%`,
                                background: STAT_BAR_COLORS[key],
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className={s.statTotalRow}>
                    <span>합계</span>
                    <strong>{activePokemon.total}</strong>
                  </div>
                </section>

                {showEvolutionNav ? (
                  <section className={s.evolutionSection}>
                    <div className={s.evolutionRow}>
                      <div className={s.evolutionSidePrev}>
                        {prevEvolutionTargets.map(({ nameKo, pokemon: target }) => (
                          <button
                            key={`prev-${nameKo}`}
                            type="button"
                            className={s.evolutionBtn}
                            disabled={!target}
                            onClick={() => handleEvolutionSelect(target)}
                          >
                            <span className={s.evolutionArrow} aria-hidden>
                              &lt;
                            </span>
                            <span className={s.evolutionLabel}>진화전</span>
                            <span className={s.evolutionName}>{nameKo}</span>
                          </button>
                        ))}
                      </div>
                      <div className={s.evolutionSideNext}>
                        {nextEvolutionTargets.map(({ nameKo, pokemon: target }) => (
                          <button
                            key={`next-${nameKo}`}
                            type="button"
                            className={`${s.evolutionBtn} ${s.evolutionBtnNext}`}
                            disabled={!target}
                            onClick={() => handleEvolutionSelect(target)}
                          >
                            <span className={s.evolutionName}>{nameKo}</span>
                            <span className={s.evolutionLabel}>진화후</span>
                            <span className={s.evolutionArrow} aria-hidden>
                              &gt;
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                ) : null}

                <section>
                  <h3 className={s.sectionTitle}>
                    특성 <p>클릭 시 같은 특성 포켓몬 목록</p>
                  </h3>
                  {regularAbilities.length === 0 && hiddenAbilities.length === 0 ? (
                    <p className={s.statusText}>특성 정보 없음</p>
                  ) : (
                    <ul className={s.abilityList}>
                      {regularAbilities.map((name) => (
                        <li
                          key={`ability-${name}`}
                          className={`${s.abilityItem} ${
                            selectedAbilityName === name ? s.abilityItemSelected : ''
                          }`}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleAbilitySelect(name)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleAbilitySelect(name);
                            }
                          }}
                        >
                          <span className={s.abilityName}>{name}</span>
                          <p className={s.abilitySummary}>
                            {getAbilitySummary(name) ?? '설명 없음'}
                          </p>
                        </li>
                      ))}
                      {hiddenAbilities.map((name) => (
                        <li
                          key={`s-ability-${name}`}
                          className={`${s.abilityItem} ${s.abilityHidden} ${
                            selectedAbilityName === name ? s.abilityItemSelected : ''
                          }`}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleAbilitySelect(name)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleAbilitySelect(name);
                            }
                          }}
                        >
                          <span className={s.abilityName}>{name}</span>
                          <p className={s.abilitySummary}>
                            {getAbilitySummary(name) ?? '설명 없음'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className={s.skillSection}>
                  <h3 className={s.sectionTitle}>
                    배울 수 있는 기술
                    {pochampsActive ? ' · 포챔스' : ''}{' '}
                    <p>클릭 시 배울 수 있는 포켓몬 목록</p>
                    <div
                      className={s.moveSortRow}
                      role="group"
                      aria-label="기술 정렬"
                    >
                      {MOVE_SORT_LABELS.map(({ key, label }, index) => {
                        const dir = moveSortDirs[key];
                        const arrow = dir === 'asc' ? '↑' : '↓';
                        const active = moveSortKey === key;
                        return (
                          <React.Fragment key={key}>
                            {index > 0 ? (
                              <span className={s.moveSortSep} aria-hidden>
                                /
                              </span>
                            ) : null}
                            <button
                              type="button"
                              className={`${s.moveSortBtn} ${active ? s.moveSortBtnActive : ''}`}
                              onClick={() => handleMoveSortClick(key)}
                              aria-pressed={active}
                              aria-label={`${label} ${dir === 'asc' ? '오름차순' : '내림차순'} 정렬`}
                            >
                              {label}
                              {arrow}
                            </button>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </h3>
                  <div className={s.sectionTitle}>
                    <p>
                      데이터가 정확하지 않습니다. 자세한 데이터는 &nbsp;
                      <a
                        href={`https://pokemon.fandom.com/ko/wiki/${encodeURIComponent(getNamuWikiNameKo(activePokemon.nameKo))}_(포켓몬)#배우는_기술`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="skillBtn"
                      >
                        팬덤위키 기술
                      </a>
                    </p>
                  </div>
                  {movesLoading ? (
                    <p className={s.statusText}>기술 목록 불러오는 중…</p>
                  ) : movesError ? (
                    <p className={s.errorText}>{movesError}</p>
                  ) : sortedMoves.length === 0 ? (
                    <p className={s.statusText}>배울 수 있는 기술이 없습니다.</p>
                  ) : (
                    <ul className={s.moveList}>
                      {sortedMoves.map((move) => {
                        const typeKo = getMoveTypeKo(move.type);
                        const selected = selectedMoveId === move.id;
                        return (
                          <li
                            key={move.id}
                            className={`${s.moveItem} ${selected ? s.moveItemSelected : ''}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleMoveSelect(move)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                handleMoveSelect(move);
                              }
                            }}
                          >
                            <span className={s.moveName}>{move.koreanName}</span>
                            <span className={s.moveStats}>
                              {getMoveStatsTitle(move, pochampsActive)}
                            </span>
                            <span
                              className={s.moveTypeBadge}
                              style={{ background: TYPE_COLOR[typeKo] ?? '#999' }}
                            >
                              {typeKo}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>

            <div className={s.panel} aria-hidden={!showList}>
              <div className={s.listContent}>
                <h2 className={s.listTitle}>
                  {listFilter ? getListFilterTitle(listFilter) : '포켓몬 목록'}
                  {listFilter?.kind === 'stat' ? (
                    <span className={s.statValueControl}>
                      <button
                        type="button"
                        className={s.statValueBtn}
                        onClick={() => handleStatFilterValueChange(-1)}
                        disabled={listFilter.value <= BASE_STAT_MIN}
                        aria-label={`${listFilter.label} 1 감소`}
                      >
                        −
                      </button>
                      <span className={s.statValue}>{listFilter.value}</span>
                      <button
                        type="button"
                        className={s.statValueBtn}
                        onClick={() => handleStatFilterValueChange(1)}
                        disabled={listFilter.value >= BASE_STAT_MAX}
                        aria-label={`${listFilter.label} 1 증가`}
                      >
                        +
                      </button>
                    </span>
                  ) : null}
                  <span className={s.listCount}>
                    {listFilter?.kind === 'move' && moveLearnersLoading
                      ? '불러오는 중…'
                      : `${matchedCount}마리`}
                  </span>
                </h2>
                <div className={s.listControls}>
                  <div className={s.sortRow} role="group" aria-label="포켓몬 정렬">
                    {POKEMON_SORT_LABELS.map(({ key, label }, index) => {
                      const dir = pokemonSortDirs[key];
                      const arrow = dir === 'asc' ? '↑' : '↓';
                      const active = pokemonSortKey === key;
                      return (
                        <React.Fragment key={key}>
                          {index > 0 ? (
                            <span className={s.controlSep} aria-hidden>
                              /
                            </span>
                          ) : null}
                          <button
                            type="button"
                            className={`${s.sortBtn} ${active ? s.sortBtnActive : ''}`}
                            onClick={() => handlePokemonSortClick(key)}
                            aria-pressed={active}
                            aria-label={`${label} ${dir === 'asc' ? '오름차순' : '내림차순'} 정렬`}
                          >
                            {label}
                            {arrow}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className={s.backToInitialBtn}
                    onClick={handleBackToInitial}
                    aria-label={`${initialPokemon.nameKo} 정보로 돌아가기`}
                  >
                    처음으로
                  </button>
                </div>
                <div className={s.pokemonList}>
                  {listFilter?.kind === 'move' && moveLearnersLoading ? (
                    <p className={s.empty}>포켓몬 목록을 불러오는 중…</p>
                  ) : listFilter?.kind === 'move' && moveLearnersError ? (
                    <p className={s.emptyError}>{moveLearnersError}</p>
                  ) : matchedPokemon.length === 0 ? (
                    <p className={s.empty}>해당 조건의 포켓몬이 없습니다.</p>
                  ) : listFilter?.kind === 'stat' && listOriginPokemon ? (
                    <>
                      <p className={s.listSectionLabel}>
                        현재 포켓몬 - {listFilter.label}{' '}
                        {Number(listOriginPokemon[listFilter.key])}
                      </p>
                      {matchedPokemon
                        .filter((entry) => isSamePokemon(entry, listOriginPokemon))
                        .map((entry) => (
                          <PokemonRow
                            key={`origin-${entry.id}`}
                            pokemon={entry}
                            isCurrent={
                              entry.id === activePokemon.id ||
                              entry.name === activePokemon.name
                            }
                            isOrigin
                            onViewInfo={handleViewInfoFromList}
                            onAddToTeam={handleListAddToTeam}
                          />
                        ))}
                      <div className={s.listSectionDivider} role="separator">
                        <span className={s.listSectionDividerLine} aria-hidden />
                        <span className={s.listSectionDividerText}>
                          {listFilter.label} {listFilter.value} 포켓몬 목록
                        </span>
                        <span className={s.listSectionDividerLine} aria-hidden />
                      </div>
                      {matchedPokemon.filter(
                        (entry) => !isSamePokemon(entry, listOriginPokemon),
                      ).length === 0 ? (
                        <p className={s.emptyInline}>
                          해당 종족값의 포켓몬이 없습니다.
                        </p>
                      ) : (
                        matchedPokemon
                          .filter(
                            (entry) => !isSamePokemon(entry, listOriginPokemon),
                          )
                          .map((entry) => (
                            <PokemonRow
                              key={entry.id}
                              pokemon={entry}
                              isCurrent={
                                entry.id === activePokemon.id ||
                                entry.name === activePokemon.name
                              }
                              onViewInfo={handleViewInfoFromList}
                              onAddToTeam={handleListAddToTeam}
                            />
                          ))
                      )}
                    </>
                  ) : (
                    matchedPokemon.map((entry) => (
                      <PokemonRow
                        key={entry.id}
                        pokemon={entry}
                        isCurrent={
                          entry.id === activePokemon.id ||
                          entry.name === activePokemon.name
                        }
                        onViewInfo={handleViewInfoFromList}
                        onAddToTeam={handleListAddToTeam}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          className={`${s.arrow} ${s.rightArrow} ${eActive ? s.arrowActive : ''}`}
          disabled={!eActive}
          aria-label="관련 포켓몬 목록으로"
          onClick={goList}
        >
          E
        </button>
      </ModalFrame>
      {typeCalcOpen ? (
        <TypeCalcModal setOnModal={setTypeCalcOpen} dimClick />
      ) : null}
    </>
  );
};

export default SelectPokeModal;
