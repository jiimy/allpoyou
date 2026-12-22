'use client';

import classNames from 'classnames';
import dynamic from 'next/dynamic';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import ModalFrame from '@/components/portalModal/ModalFrame';
import PokemonDetailSearch, {
  ALL_POKEMON_GENERATIONS,
  comparePokemonStatRules,
  type PokemonStatSortKey,
  type PokemonStatSortRule,
} from '@/components/pokemonDetailSearch/PokemonDetailSearch';
import PokemonRow from '@/components/pokemonRow/PokemonRow';
import TypePicker from '@/components/type/TypePicker';
import TypeResult from '@/components/type/TypeResult';
import { typeTranslation } from '@/constants/pokemonType';
import { TYPE_COLOR } from '@/constants/pokemonTypeColor';
import { useModalShortcut } from '@/hooks/useModalShortcut';
import {
  fetchPokemonList,
  type Pokemon,
} from '@/store/PokemonStore';
import { usePokemonPickStore } from '@/store/PokemonPickStore';
import { useTeamModalStore } from '@/store/TeamModalStore';
import { useTypeCalcStore } from '@/store/TypeCalcStore';
import {
  pickPokemonListFilterOptions,
  usePokemonListFilterStore,
} from '@/store/PokemonListFilterStore';
import { useShallow } from 'zustand/react/shallow';
import { useSearchHistoryStore } from '@/store/SearchHistoryStore';
import type { ChildrenModalType } from '@/types/modal';
import { applyPokemonListFilters } from '@/utils/pokemonListFilter';

import s from './typeCalcModal.module.scss';

/** SelectPokeModal ↔ TypeCalcModal 순환 import 방지 */
const SelectPokeModal = dynamic(
  () => import('@/components/portalModal/selectPokeModal/SelectPokeModal'),
  { ssr: false },
);

/** TypePicker 선택값(영문) → 포켓몬 types(한글) */
function toKoreanTypes(selected: string[]): string[] {
  return selected
    .filter(Boolean)
    .map((type) => typeTranslation[type] ?? type)
    .filter((type) => type in TYPE_COLOR);
}

/** 타입 계산기 모달 열기/닫기 단축키 */
export function useTypeCalcModalShortcut(
  setOnModal: React.Dispatch<React.SetStateAction<boolean>>,
) {
  useModalShortcut('modal-type-calc', setOnModal);
}

type TypeCalcModalProps = ChildrenModalType;
type PanelView = 'calc' | 'pokemon';
type PokemonSortKey = 'name' | 'type';
type PokemonSortDirection = 'asc' | 'desc';

const POKEMON_SORT_LABELS: { key: PokemonSortKey; label: string }[] = [
  { key: 'name', label: '이름' },
  { key: 'type', label: '타입' },
];

const DEFAULT_POKEMON_SORT_DIRS: Record<PokemonSortKey, PokemonSortDirection> = {
  name: 'asc',
  type: 'desc',
};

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

const TypeCalcModal = ({
  setOnModal,
  dimClick,
  isDim = true,
  className,
}: TypeCalcModalProps) => {
  const mode = useTypeCalcStore((state) => state.mode);
  const attackSelected = useTypeCalcStore((state) => state.attackSelected);
  const defenseSelected = useTypeCalcStore((state) => state.defenseSelected);
  const recommendOn = useTypeCalcStore((state) => state.recommendOn);
  const setMode = useTypeCalcStore((state) => state.setMode);
  const setAttackSelected = useTypeCalcStore((state) => state.setAttackSelected);
  const setDefenseSelected = useTypeCalcStore((state) => state.setDefenseSelected);
  const setRecommendOn = useTypeCalcStore((state) => state.setRecommendOn);

  const selected = mode === 'attack' ? attackSelected : defenseSelected;
  const setSelected = mode === 'attack' ? setAttackSelected : setDefenseSelected;
  const maxSelection = mode === 'attack' ? 1 : 2;

  const [panel, setPanel] = useState<PanelView>('calc');
  const [allPokemon, setAllPokemon] = useState<Pokemon[]>([]);
  const [infoPokemon, setInfoPokemon] = useState<Pokemon | null>(null);
  const [pokemonSortKey, setPokemonSortKey] = useState<PokemonSortKey>('name');
  const [pokemonSortDirs, setPokemonSortDirs] = useState(DEFAULT_POKEMON_SORT_DIRS);
  const [detailSearchOpen, setDetailSearchOpen] = useState(false);
  const [statSorts, setStatSorts] = useState<PokemonStatSortRule[]>([]);
  const [selectedGenerations, setSelectedGenerations] = useState<number[]>([]);
  const setPendingPokemon = usePokemonPickStore((state) => state.setPendingPokemon);
  const setTeamModalOpen = useTeamModalStore((state) => state.setIsOpen);
  const listFilters = usePokemonListFilterStore(
    useShallow(pickPokemonListFilterOptions),
  );

  useEffect(() => {
    useSearchHistoryStore.getState().addModalEntry('type-calc');
  }, []);

  const hasTypeSelected = selected.some((t) => Boolean(t));
  const canGoPokemon = recommendOn && hasTypeSelected;
  const showPokemon = panel === 'pokemon' && canGoPokemon;
  const eActive = !showPokemon && canGoPokemon;
  const qActive = showPokemon;

  const baseMatchedPokemon = useMemo(() => {
    const typesKo = toKoreanTypes(selected);
    if (typesKo.length === 0) return [];

    return applyPokemonListFilters(
      allPokemon.filter((p) => typesKo.every((type) => p.types.includes(type))),
      listFilters,
    );
  }, [allPokemon, selected, listFilters]);

  const availableGenerations = useMemo(() => {
    const present = new Set<number>();
    for (const pokemon of baseMatchedPokemon) {
      if (pokemon.generation > 0) present.add(pokemon.generation);
    }
    return ALL_POKEMON_GENERATIONS.filter((gen) => present.has(gen)).map(
      (gen) => Number(gen),
    );
  }, [baseMatchedPokemon]);

  useEffect(() => {
    setSelectedGenerations((prev) => {
      const next = prev.filter((gen) => availableGenerations.includes(gen));
      return next.length === prev.length ? prev : next;
    });
  }, [availableGenerations]);

  const matchedPokemon = useMemo(() => {
    let list = baseMatchedPokemon;

    if (selectedGenerations.length > 0) {
      list = list.filter((pokemon) =>
        selectedGenerations.includes(pokemon.generation),
      );
    }

    return [...list].sort((a, b) => {
      if (statSorts.length > 0) {
        const byStats = comparePokemonStatRules(a, b, statSorts);
        if (byStats !== 0) return byStats;
      }
      return comparePokemonSort(
        a,
        b,
        pokemonSortKey,
        pokemonSortDirs[pokemonSortKey],
      );
    });
  }, [
    baseMatchedPokemon,
    selectedGenerations,
    statSorts,
    pokemonSortKey,
    pokemonSortDirs,
  ]);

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

  const handleStatSortClick = useCallback((key: PokemonStatSortKey) => {
    setStatSorts((prev) => {
      const index = prev.findIndex((rule) => rule.key === key);
      if (index >= 0) return prev.filter((_, i) => i !== index);
      return [...prev, { key, direction: 'desc' }];
    });
  }, []);

  const handleStatSortDirectionClick = useCallback((key: PokemonStatSortKey) => {
    setStatSorts((prev) =>
      prev.map((rule) =>
        rule.key === key
          ? {
              ...rule,
              direction: rule.direction === 'asc' ? 'desc' : 'asc',
            }
          : rule,
      ),
    );
  }, []);

  const handleStatSortReset = useCallback(() => {
    setStatSorts([]);
  }, []);

  const handleGenerationToggle = useCallback((generation: number) => {
    setSelectedGenerations((prev) =>
      prev.includes(generation)
        ? prev.filter((entry) => entry !== generation)
        : [...prev, generation],
    );
  }, []);

  const handleGenerationReset = useCallback(() => {
    setSelectedGenerations([]);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPokemonList().then((list) => {
      if (!cancelled) setAllPokemon(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const goPokemon = useCallback(() => {
    if (!canGoPokemon) return;
    setPanel('pokemon');
  }, [canGoPokemon]);

  const goCalc = useCallback(() => {
    if (!showPokemon) return;
    setPanel('calc');
  }, [showPokemon]);

  useEffect(() => {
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
        goPokemon();
      } else if (key === 'q' && qActive) {
        event.preventDefault();
        goCalc();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eActive, qActive, goPokemon, goCalc]);

  const handleViewInfo = useCallback((pokemon: Pokemon) => {
    setInfoPokemon(pokemon);
  }, []);

  const handleAddToTeam = useCallback(
    (pokemon: Pokemon) => {
      setPendingPokemon(pokemon);
      setTeamModalOpen(true);
    },
    [setPendingPokemon, setTeamModalOpen],
  );

  return (
    <>
    <ModalFrame
      setOnModal={setOnModal}
      isDim={dimClick || isDim}
      onClose
      dimClick={dimClick}
      className={classNames(className, s.modal)}
    >
      <button
        type="button"
        className={classNames(s.leftArrow, s.arrow, { [s.arrowActive]: qActive })}
        disabled={!qActive}
        aria-label="타입 선택 화면으로"
        onClick={goCalc}
      >
        Q
      </button>

      <div className={s.viewport}>
        <div
          className={classNames(s.slider, {
            [s.sliderPokemon]: showPokemon,
          })}
        >
          <div className={s.panel}>
            <div className={s.content}>
              <div className={s.titleRow}>
                <h2 className={s.title}>타입 계산기</h2>
                <label className={s.checkbox}>
                  <input
                    type="checkbox"
                    className={s.checkboxInput}
                    checked={recommendOn}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setRecommendOn(next);
                      if (!next) setPanel('calc');
                    }}
                  />
                  포켓몬 추천
                </label>
              </div>

              <div className={s.modeTabs} role="tablist" aria-label="계산 모드">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'attack'}
                  className={classNames(s.modeTab, {
                    [s.modeTabActive]: mode === 'attack',
                  })}
                  onClick={() => setMode('attack')}
                >
                  공격타입
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'defense'}
                  className={classNames(s.modeTab, {
                    [s.modeTabActive]: mode === 'defense',
                  })}
                  onClick={() => setMode('defense')}
                >
                  방어타입
                </button>
              </div>

              <div className={s.typeWrap}>
                <div className={s.pickerPanel}>
                  <p className={s.panelLabel}>타입 선택</p>
                  <TypePicker
                    selected={selected}
                    onChange={setSelected}
                    maxSelection={maxSelection}
                    className={s.pickerGrid}
                  />
                </div>
                <div className={s.resultPanel}>
                  <TypeResult
                    mode={mode}
                    select={selected}
                    className={s.resultContent}
                    typeAreaClassName={s.resultGrid}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className={s.panel} aria-hidden={!showPokemon}>
            <div className={s.content}>
              <h2 className={s.title}>
                추천 포켓몬
                <span className={s.count}>
                  {matchedPokemon.length}마리 · {toKoreanTypes(selected).join(' / ')}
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
                          className={classNames(s.sortBtn, {
                            [s.sortBtnActive]: active,
                          })}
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
                  className={classNames(s.detailToggle, {
                    [s.detailToggleActive]: detailSearchOpen,
                  })}
                  aria-expanded={detailSearchOpen}
                  onClick={() => setDetailSearchOpen((prev) => !prev)}
                >
                  상세검색
                </button>
              </div>
              {detailSearchOpen ? (
                <PokemonDetailSearch
                  mode="panel"
                  showStats
                  showGenerations
                  statSorts={statSorts}
                  onStatSortClick={handleStatSortClick}
                  onStatSortDirectionClick={handleStatSortDirectionClick}
                  onStatSortReset={handleStatSortReset}
                  availableGenerations={availableGenerations}
                  selectedGenerations={selectedGenerations}
                  onGenerationToggle={handleGenerationToggle}
                  onGenerationReset={handleGenerationReset}
                />
              ) : null}
              <div className={s.pokemonList}>
                {matchedPokemon.length === 0 ? (
                  <p className={s.empty}>해당 타입의 포켓몬이 없습니다.</p>
                ) : (
                  matchedPokemon.map((pokemon) => (
                    <PokemonRow
                      key={pokemon.id}
                      pokemon={pokemon}
                      onViewInfo={handleViewInfo}
                      onAddToTeam={handleAddToTeam}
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
        className={classNames(s.rightArrow, s.arrow, { [s.arrowActive]: eActive })}
        disabled={!eActive}
        aria-label="추천 포켓몬 목록으로"
        onClick={goPokemon}
      >
        E
      </button>
    </ModalFrame>
    {infoPokemon ? (
      <SelectPokeModal
        pokemon={infoPokemon}
        setOnModal={(open) => {
          if (!open) setInfoPokemon(null);
        }}
      />
    ) : null}
    </>
  );
};

export default TypeCalcModal;
