'use client';

import Image from 'next/image';
import React, { useEffect, useRef, useState } from 'react';

import PokemonTooltip from '@/components/pokemonTooltip/PokemonTooltip';
import { TYPE_COLOR } from '@/constants/pokemonTypeColor';
import type { Pokemon } from '@/store/PokemonStore';
import { getPokemonStaticImage } from '@/utils/pokemonDisplay';

import s from './pokemonRow.module.scss';

type PokemonRowProps = {
  pokemon: Pokemon;
  onViewInfo: (pokemon: Pokemon) => void;
  onAddToTeam: (pokemon: Pokemon) => void;
  /** SelectPokeModal 목록에서만 사용 */
  isCurrent?: boolean;
  /** 종족값 비교용 기준 포켓몬(목록 상단 고정) */
  isOrigin?: boolean;
  className?: string;
};

function PokemonRow({
  pokemon,
  onViewInfo,
  onAddToTeam,
  isCurrent = false,
  isOrigin = false,
  className,
}: PokemonRowProps) {
  const [imageError, setImageError] = useState(false);
  const [tooltipDismissed, setTooltipDismissed] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const imageUrl = getPokemonStaticImage(pokemon.images);

  useEffect(() => {
    setImageError(false);
  }, [imageUrl]);

  const dismissTooltip = () => {
    setTooltipDismissed(true);
    rowRef.current?.blur();
  };

  return (
    <div
      ref={rowRef}
      className={`${s.row} ${isCurrent ? s.rowCurrent : ''} ${isOrigin ? s.rowOrigin : ''}${className ? ` ${className}` : ''} pokemonTooltipHost${tooltipDismissed ? ' tooltipDismissed' : ''}`}
      tabIndex={0}
      onMouseLeave={() => setTooltipDismissed(false)}
    >
      <PokemonTooltip
        onViewInfo={(event) => {
          event.stopPropagation();
          dismissTooltip();
          onViewInfo(pokemon);
        }}
        onAddToTeam={(event) => {
          event.stopPropagation();
          dismissTooltip();
          onAddToTeam(pokemon);
        }}
      />
      <div className={s.thumb}>
        {imageUrl && !imageError ? (
          <Image
            src={imageUrl}
            alt={pokemon.nameKo}
            width={40}
            height={40}
            unoptimized
            onError={() => setImageError(true)}
          />
        ) : (
          <span className={s.thumbFallback}>?</span>
        )}
      </div>
      <div className={s.meta}>
        <span className={s.name}>
          <span className={s.number}>#{pokemon.number}</span>
          {pokemon.nameKo}
          {isOrigin ? <span className={s.originBadge}>기준</span> : null}
          {isCurrent ? <span className={s.currentBadge}>현재</span> : null}
        </span>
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
      </div>
    </div>
  );
}

export default PokemonRow;
