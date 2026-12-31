'use client';

import { useRef } from 'react';

import {
  POKEDEX_TAGS,
  type PokedexTagSelection,
} from '@/store/PokemonStore';

import s from './pokedexTagFilter.module.scss';

const LONG_PRESS_MS = 300;

type PokedexTagFilterProps = {
  selections: PokedexTagSelection[];
  onCycleTag: (tag: string) => void;
  onClearTag: (tag: string) => void;
  onClear: () => void;
};

function isGenerationTag(tag: string) {
  return /^\d+세대$/.test(tag);
}

function isLegendarySubTag(tag: string) {
  return tag === '초전설' || tag === '준전설';
}

type TagButtonProps = {
  tag: string;
  label: string;
  showActive: boolean;
  showExclude: boolean;
  ariaLabel: string;
  canLongPressClear: boolean;
  onCycleTag: (tag: string) => void;
  onClearTag: (tag: string) => void;
};

function TagButton({
  tag,
  label,
  showActive,
  showExclude,
  ariaLabel,
  canLongPressClear,
  onCycleTag,
  onClearTag,
}: TagButtonProps) {
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current == null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const handlePointerDown = () => {
    longPressedRef.current = false;
    clearTimer();
    if (!canLongPressClear) return;

    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      timerRef.current = null;
      onClearTag(tag);
    }, LONG_PRESS_MS);
  };

  const handlePointerEnd = () => {
    clearTimer();
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onCycleTag(tag);
  };

  return (
    <button
      type="button"
      className={`${s.tagBtn} ${showActive ? s.tagBtnActive : ''} ${showExclude ? s.tagBtnExclude : ''}`}
      aria-pressed={showActive || showExclude}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(event) => {
        if (canLongPressClear) event.preventDefault();
      }}
      onClick={handleClick}
    >
      {label}
    </button>
  );
}

export default function PokedexTagFilter({
  selections,
  onCycleTag,
  onClearTag,
  onClear,
}: PokedexTagFilterProps) {
  const modeByTag = new Map(
    selections.map((entry) => [entry.tag, entry.mode] as const),
  );
  const noneActive = selections.length === 0;
  const legendInclude = modeByTag.get('전설') === 'include';
  const ultraIncluded = modeByTag.get('초전설') === 'include';
  const quasiIncluded = modeByTag.get('준전설') === 'include';
  const ultraExcluded = modeByTag.get('초전설') === 'exclude';
  const quasiExcluded = modeByTag.get('준전설') === 'exclude';
  // 초전설·준전설을 둘 다 include하면 전설 그룹 전체 선택으로 취급
  const bothSubsIncluded = ultraIncluded && quasiIncluded;
  // 초전설·준전설을 둘 다 제외하면 전설 그룹 전체 선택 UI는 끔
  const bothSubsExcluded = legendInclude && ultraExcluded && quasiExcluded;
  const legendGroupSelected =
    (legendInclude && !bothSubsExcluded) || bothSubsIncluded;

  return (
    <div className={s.wrap} role="group" aria-label="도감 태그 필터">
      <button
        type="button"
        className={`${s.tagBtn} ${noneActive ? s.tagBtnActive : ''}`}
        aria-pressed={noneActive}
        onClick={onClear}
      >
        전체
      </button>
      {POKEDEX_TAGS.map((tag) => {
        const mode = modeByTag.get(tag);
        const include = mode === 'include';
        const exclude = mode === 'exclude';
        const isGen = isGenerationTag(tag);
        const isSub = isLegendarySubTag(tag);
        // 전설 그룹 선택 시 아직 제외하지 않은 초전설/준전설은 선택 UI
        const subActiveLook = isSub && legendGroupSelected && !mode;
        const showActive =
          tag === '전설' ? legendGroupSelected : include || subActiveLook;
        // 둘 다 제외면 전설 그룹 필터 해제와 맞춰 기본 UI (하나만 제외일 때는 빨간 제외 UI)
        const showExclude = exclude && !(isSub && bothSubsExcluded);
        const subExcludeUnderLegend = isSub && legendInclude && exclude;
        const showDividerBefore =
          tag === '전설' ||
          tag === '환상' ||
          tag === '울트라비스트' ||
          tag === '패러독스';
        const isOrCategory =
          tag === '전설' ||
          tag === '환상' ||
          tag === '울트라비스트' ||
          tag === '패러독스';
        const showExcludeLabel = exclude && !(isSub && bothSubsExcluded);
        // 선택(활성) 상태에서만 길게 누르기 → 선택 해제 (제외로 가지 않음)
        const canLongPressClear = showActive && !showExclude;

        const ariaLabel = include
          ? isGen || isOrCategory
            ? `${tag} 포함 (짧게: 제외, 길게: 선택 해제)`
            : `${tag}만 보기 (짧게: 제외, 길게: 선택 해제)`
          : exclude
            ? subExcludeUnderLegend
              ? `전설 중 ${tag} 제외 (다시 누르면 해제)`
              : `${tag} 제외 (다시 누르면 해제)`
            : subActiveLook
              ? `전설 중 ${tag} 제외 필터 켜기`
              : isGen || isOrCategory
                ? `${tag} 필터 (다른 태그와 함께 선택 가능)`
                : `${tag} 필터`;

        return (
          <span key={tag} className={s.tagItem}>
            {showDividerBefore ? (
              <span className={s.divider} aria-hidden>
                |
              </span>
            ) : null}
            <TagButton
              tag={tag}
              label={showExcludeLabel ? `${tag}제외` : tag}
              showActive={showActive}
              showExclude={showExclude}
              ariaLabel={ariaLabel}
              canLongPressClear={canLongPressClear}
              onCycleTag={onCycleTag}
              onClearTag={onClearTag}
            />
          </span>
        );
      })}
    </div>
  );
}
