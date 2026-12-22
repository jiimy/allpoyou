'use client';

import { TYPE_COLOR } from '@/constants/pokemonTypeColor';
import type { Pokemon } from '@/store/PokemonStore';

import s from './pokemonDetailSearch.module.scss';

export type PokemonStatSortKey = 'H' | 'A' | 'B' | 'C' | 'D' | 'S' | 'total';
export type PokemonStatSortDirection = 'asc' | 'desc';
export type PokemonTypeSlotSort = 'front' | 'back';

export type PokemonStatSortRule = {
  key: PokemonStatSortKey;
  direction: PokemonStatSortDirection;
};

/** @deprecated Prefer PokemonStatSortKey */
export type PokedexStatSortKey = PokemonStatSortKey;
/** @deprecated Prefer PokemonStatSortDirection */
export type PokedexStatSortDirection = PokemonStatSortDirection;
/** @deprecated Prefer PokemonTypeSlotSort */
export type PokedexTypeSlotSort = PokemonTypeSlotSort;
/** @deprecated Prefer PokemonStatSortRule */
export type PokedexStatSortRule = PokemonStatSortRule;

export const POKEMON_STAT_SORT_OPTIONS: {
  key: PokemonStatSortKey;
  label: string;
}[] = [
  { key: 'H', label: 'HP' },
  { key: 'A', label: '공격' },
  { key: 'B', label: '방어' },
  { key: 'C', label: '특공' },
  { key: 'D', label: '특방' },
  { key: 'S', label: '스피드' },
  { key: 'total', label: '총합' },
];

export const ALL_POKEMON_GENERATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function getPokemonStatSortValue(
  pokemon: Pokemon,
  key: PokemonStatSortKey,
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

export function comparePokemonStatRules(
  a: Pokemon,
  b: Pokemon,
  rules: PokemonStatSortRule[],
): number {
  for (const rule of rules) {
    const av = getPokemonStatSortValue(a, rule.key);
    const bv = getPokemonStatSortValue(b, rule.key);
    if (!Number.isFinite(av) && !Number.isFinite(bv)) continue;
    if (!Number.isFinite(av)) return 1;
    if (!Number.isFinite(bv)) return -1;
    if (av === bv) continue;
    return rule.direction === 'asc' ? av - bv : bv - av;
  }
  return 0;
}

type PokemonDetailSearchProps = {
  /** details: 도감처럼 summary 토글 / panel: 부모가 연 패널만 렌더 */
  mode?: 'details' | 'panel';
  className?: string;

  showStats?: boolean;
  showTypeSlot?: boolean;
  showGenerations?: boolean;
  showTypes?: boolean;

  /** 종족값 */
  statSorts?: PokemonStatSortRule[];
  onStatSortClick?: (key: PokemonStatSortKey) => void;
  onStatSortDirectionClick?: (key: PokemonStatSortKey) => void;
  onStatSortReset?: () => void;

  /** 앞/뒷 타입 */
  typeSlotSort?: PokemonTypeSlotSort | null;
  onTypeSlotSortChange?: (slot: PokemonTypeSlotSort) => void;
  onTypeSlotReset?: () => void;
  typeSlotEnabled?: boolean;
  dualTypeFirst?: boolean;
  onDualTypeFirstToggle?: () => void;

  /** 세대 */
  availableGenerations?: number[];
  selectedGenerations?: number[];
  onGenerationToggle?: (generation: number) => void;
  onGenerationReset?: () => void;

  /** 타입 */
  availableTypes?: string[];
  selectedTypes?: string[];
  onTypeToggle?: (type: string) => void;
  onTypeFilterReset?: () => void;
};

export default function PokemonDetailSearch({
  mode = 'details',
  className,
  showStats = false,
  showTypeSlot = false,
  showGenerations = false,
  showTypes = false,
  statSorts = [],
  onStatSortClick,
  onStatSortDirectionClick,
  onStatSortReset,
  typeSlotSort = null,
  onTypeSlotSortChange,
  onTypeSlotReset,
  typeSlotEnabled = true,
  dualTypeFirst = false,
  onDualTypeFirstToggle,
  availableGenerations = [],
  selectedGenerations = [],
  onGenerationToggle,
  onGenerationReset,
  availableTypes = [],
  selectedTypes = [],
  onTypeToggle,
  onTypeFilterReset,
}: PokemonDetailSearchProps) {
  const body = (
    <>
      {showStats && onStatSortClick && onStatSortDirectionClick && onStatSortReset ? (
        <div className={s.wrap} role="group" aria-label="종족값 복합 정렬">
          {POKEMON_STAT_SORT_OPTIONS.map(({ key, label }) => {
            const ruleIndex = statSorts.findIndex((rule) => rule.key === key);
            const active = ruleIndex >= 0;
            const rule = active ? statSorts[ruleIndex] : null;
            const arrow = rule?.direction === 'asc' ? '↑' : '↓';
            return (
              <div
                key={key}
                className={`${s.statGroup} ${active ? s.statGroupActive : ''}`}
              >
                <button
                  type="button"
                  className={s.statLabelBtn}
                  aria-pressed={active}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onStatSortClick(key);
                  }}
                >
                  {active ? (
                    <span className={s.priority}>{ruleIndex + 1}</span>
                  ) : null}
                  {label}
                </button>
                <button
                  type="button"
                  className={s.statDirBtn}
                  disabled={!active}
                  aria-label={`${label} ${rule?.direction === 'asc' ? '오름차순' : '내림차순'}, 방향 전환`}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onStatSortDirectionClick(key);
                  }}
                >
                  {arrow}
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className={s.resetBtn}
            disabled={statSorts.length === 0}
            onClick={onStatSortReset}
          >
            리셋
          </button>
        </div>
      ) : null}

      {showTypeSlot &&
      onTypeSlotSortChange &&
      onTypeSlotReset ? (
        <div className={s.wrap} role="group" aria-label="타입 위치 정렬">
          <button
            type="button"
            className={`${s.btn} ${typeSlotSort === 'front' ? s.btnActive : ''}`}
            aria-pressed={typeSlotSort === 'front'}
            disabled={!typeSlotEnabled}
            onClick={() => onTypeSlotSortChange('front')}
          >
            앞 타입
          </button>
          <button
            type="button"
            className={`${s.btn} ${typeSlotSort === 'back' ? s.btnActive : ''}`}
            aria-pressed={typeSlotSort === 'back'}
            disabled={!typeSlotEnabled}
            onClick={() => onTypeSlotSortChange('back')}
          >
            뒷 타입
          </button>
          {onDualTypeFirstToggle ? (
            <button
              type="button"
              className={`${s.btn} ${dualTypeFirst ? s.btnActive : ''}`}
              aria-pressed={dualTypeFirst}
              onClick={onDualTypeFirstToggle}
            >
              2개타입우선
            </button>
          ) : null}
          <button
            type="button"
            className={s.resetBtn}
            disabled={typeSlotSort == null}
            onClick={onTypeSlotReset}
          >
            리셋
          </button>
        </div>
      ) : null}

      {showGenerations &&
      onGenerationToggle &&
      onGenerationReset &&
      availableGenerations.length > 0 ? (
        <div className={s.wrap} role="group" aria-label="세대 필터">
          {availableGenerations.map((generation) => {
            const active = selectedGenerations.includes(generation);
            return (
              <button
                key={generation}
                type="button"
                className={`${s.btn} ${active ? s.btnActive : ''}`}
                aria-pressed={active}
                onClick={() => onGenerationToggle(generation)}
              >
                {generation}세대
              </button>
            );
          })}
          <button
            type="button"
            className={s.resetBtn}
            disabled={selectedGenerations.length === 0}
            onClick={onGenerationReset}
          >
            리셋
          </button>
        </div>
      ) : null}

      {showTypes &&
      onTypeToggle &&
      onTypeFilterReset &&
      availableTypes.length > 0 ? (
        <div className={s.wrap} role="group" aria-label="리스트 타입 필터">
          {availableTypes.map((type) => {
            const active = selectedTypes.includes(type);
            return (
              <button
                key={type}
                type="button"
                className={`${s.typeFilterBtn} ${active ? s.typeFilterBtnActive : ''}`}
                style={
                  active
                    ? {
                        background: TYPE_COLOR[type] ?? '#999',
                        borderColor: 'transparent',
                        color: '#fff',
                      }
                    : {
                        borderColor: TYPE_COLOR[type] ?? '#ddd',
                        color: TYPE_COLOR[type] ?? '#444',
                      }
                }
                aria-pressed={active}
                aria-label={
                  active ? `${type} 타입 필터 해제` : `${type} 타입만 보기`
                }
                onClick={() => onTypeToggle(type)}
              >
                {type}
              </button>
            );
          })}
          <button
            type="button"
            className={s.resetBtn}
            disabled={selectedTypes.length === 0}
            onClick={onTypeFilterReset}
          >
            리셋
          </button>
        </div>
      ) : null}
    </>
  );

  if (mode === 'panel') {
    return <div className={`${s.panelOnly} ${className ?? ''}`.trim()}>{body}</div>;
  }

  return (
    <details className={`${s.details} ${className ?? ''}`.trim()}>
      <summary className={s.summary}>상세검색</summary>
      <div className={s.panel}>{body}</div>
    </details>
  );
}
