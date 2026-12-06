'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SearchBar from '@/components/searchBar/SearchBar';
import { teamMatchesPokemonQuery } from '@/utils/publicTeamDisplay';
import { usePochampsStore } from '@/store/PochampsStore';
import { useUrlQueryParams } from '@/hooks/useUrlQueryParams';
import type { PublicTeam } from '@/app/public-teams/actions';
import CanclePublicTeam from '@/components/portalModal/cancelPublicTeamModal/CanclePublicTeam';
import PublicTeamItem from './PublicTeamItem';
import CloneTeamModal from './CloneTeamModal';
import s from './publicTeam.module.scss';

const PAGE_SIZE = 8;

type PublicTeamFeedProps = {
  teams: PublicTeam[];
  likedTeamIds: string[];
  currentUserDbId: string | null;
  emptyMessage?: string;
  showLikeButton?: boolean;
  showLikeCount?: boolean;
  showSearch?: boolean;
  enableTeamClone?: boolean;
  enableUnpublish?: boolean;
};

function getLikeTargetId(team: PublicTeam): string {
  return team.likeTargetId ?? team.id;
}

function PublicTeamFeedInner({
  teams: initialTeams,
  likedTeamIds,
  currentUserDbId,
  emptyMessage = '표시할 공개 팀이 없습니다.',
  showLikeButton = true,
  showLikeCount = false,
  showSearch = true,
  enableTeamClone = false,
  enableUnpublish = false,
}: PublicTeamFeedProps) {
  const { searchParams, pushParams, replaceParams } = useUrlQueryParams();
  const keyword = searchParams.get('q') ?? '';
  const [teams, setTeams] = useState(initialTeams);
  const [cloneTarget, setCloneTarget] = useState<PublicTeam | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<PublicTeam | null>(
    null,
  );
  const [showUnpublishModal, setShowUnpublishModal] = useState(false);
  const [likedMap, setLikedMap] = useState(() => new Set(likedTeamIds));
  const [likeCounts, setLikeCounts] = useState(() =>
    Object.fromEntries(
      initialTeams.map((team) => [getLikeTargetId(team), team.likeCount]),
    ),
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const pochampsEnabled = usePochampsStore((state) => state.enabled);

  /** 랭킹(빈 검색) → 상세검색 진입은 push, 그 외는 replace — 뒤로가기로 랭킹 복귀 */
  const handleKeywordChange = useCallback(
    (value: string) => {
      const next = value.trim();
      const current = keyword.trim();
      const updates = { q: next || null };

      if (!current && next) {
        pushParams(updates);
        return;
      }
      replaceParams(updates);
    },
    [keyword, pushParams, replaceParams],
  );

  const filteredTeams = useMemo(() => {
    // 포챔스데이터 ON이면 공유 팀 검색은 하지 않고 전체 목록 유지
    if (pochampsEnabled) return teams;
    return teams.filter((team) =>
      teamMatchesPokemonQuery(team.pokemons, keyword),
    );
  }, [teams, keyword, pochampsEnabled]);

  const visibleTeams = useMemo(
    () => filteredTeams.slice(0, visibleCount),
    [filteredTeams, visibleCount],
  );

  const hasMore = visibleCount < filteredTeams.length;

  const [prevKeyword, setPrevKeyword] = useState(keyword);
  if (prevKeyword !== keyword) {
    setPrevKeyword(keyword);
    setVisibleCount(PAGE_SIZE);
  }

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(prev + PAGE_SIZE, filteredTeams.length),
          );
        }
      },
      { rootMargin: '240px' },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [filteredTeams.length, hasMore]);

  const handleLikeChange = (
    likeTargetId: string,
    liked: boolean,
    likeCount: number,
  ) => {
    setLikedMap((prev) => {
      const next = new Set(prev);
      if (liked) next.add(likeTargetId);
      else next.delete(likeTargetId);
      return next;
    });
    setLikeCounts((prev) => ({ ...prev, [likeTargetId]: likeCount }));
  };

  const handleSnapshotRemoved = (likeRowId: string) => {
    setTeams((prev) => prev.filter((team) => team.id !== likeRowId));
  };

  const handleUnpublishRequest = (team: PublicTeam) => {
    setUnpublishTarget(team);
    setShowUnpublishModal(true);
  };

  const handleUnpublishClose = () => {
    setShowUnpublishModal(false);
    setUnpublishTarget(null);
  };

  const handleUnpublished = (teamId: string) => {
    setTeams((prev) => prev.filter((team) => team.id !== teamId));
  };

  return (
    <div className={s.publicTeamFeed}>
      <div className={s.feed}>
        {showSearch ? (
          <SearchBar
            keyword={keyword}
            onKeywordChange={handleKeywordChange}
            placeholderType="main"
          />
        ) : null}

        {filteredTeams.length === 0 ? (
          pochampsEnabled ? null : (
            <>
            <p className={s.empty}>
              {keyword.trim()
                ? `"${keyword.trim()}"(으)로 검색된 팀이 없습니다.`
                : emptyMessage}
            </p>
                {/* 샘플 팀 */}
            </>
          )
        ) : (
          <div className={s.listWrap}>
            {visibleTeams.map((team) => {
              const likeTargetId = getLikeTargetId(team);
              const isLiked = team.isSnapshot
                ? true
                : likedMap.has(likeTargetId);

              return (
                <PublicTeamItem
                  key={team.id}
                  team={{
                    ...team,
                    likeCount: likeCounts[likeTargetId] ?? team.likeCount,
                  }}
                  liked={isLiked}
                  isOwnTeam={
                    !team.isSnapshot &&
                    currentUserDbId != null &&
                    team.ownerDbId === currentUserDbId
                  }
                  isLoggedIn={currentUserDbId != null}
                  showLikeButton={showLikeButton}
                  showLikeCount={showLikeCount}
                  onLikeChange={handleLikeChange}
                  onSnapshotRemoved={handleSnapshotRemoved}
                  onTeamSelect={
                    enableTeamClone ? (selectedTeam) => setCloneTarget(selectedTeam) : undefined
                  }
                  enableUnpublish={enableUnpublish}
                  onUnpublishRequest={handleUnpublishRequest}
                />
              );
            })}
            {hasMore ? (
              <div ref={sentinelRef} className={s.sentinel} aria-hidden />
            ) : null}
          </div>
        )}
      </div>
      {cloneTarget ? (
        <CloneTeamModal team={cloneTarget} onClose={() => setCloneTarget(null)} />
      ) : null}
      {showUnpublishModal && unpublishTarget ? (
        <CanclePublicTeam
          setOnModal={setShowUnpublishModal}
          dimClick
          team={unpublishTarget}
          onDismiss={handleUnpublishClose}
          onUnpublished={handleUnpublished}
        />
      ) : null}
    </div>
  );
}

export default function PublicTeamFeed(props: PublicTeamFeedProps) {
  return (
    <Suspense fallback={null}>
      <PublicTeamFeedInner {...props} />
    </Suspense>
  );
}
