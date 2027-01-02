'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useOutOfClick } from '@/hooks/useOutOfClick';
import { usePokemonTeamPersistHydrated } from '@/hooks/usePokemonTeamPersistHydrated';
import { fetchPokemonList, getCachedPokemonList } from '@/store/PokemonStore';
import TypeTableModal, {
  useTypeTableModalShortcut,
} from '@/components/portalModal/typeTableModal/TypeTableModal';
import TypeCalcModal, {
  useTypeCalcModalShortcut,
} from '@/components/portalModal/typeCalcModal/TypeCalcModal';
import TeamModal, {
  useTeamModalShortcut,
} from '@/components/portalModal/teamModal/TeamModal';
import NatureTableModal, {
  useNatureTableModalShortcut,
} from '@/components/portalModal/natureTableModal/NatureTableModal';
import { useItemPickStore } from '@/store/ItemPickStore';
import { usePokemonPickStore } from '@/store/PokemonPickStore';
import { useMovePickStore } from '@/store/MovePickStore';
import { useNaturePickStore } from '@/store/NaturePickStore';
import { usePochamsPickStore } from '@/store/PochamsPickStore';
import { useTeamModalStore } from '@/store/TeamModalStore';
import { useNoticeModalStore } from '@/store/NoticeModalStore';
import { useFloatingBtnStore } from '@/store/FloatingBtnStore';
import { useSearchBarFocusStore } from '@/store/SearchBarFocusStore';
import { useSearchHistoryStore } from '@/store/SearchHistoryStore';
import { useHeldModifiers } from '@/hooks/useHeldModifiers';
import { CURRENT_NOTICE_VERSION } from '@/components/portalModal/noticeModal/NoticeModal';
import {
  hasUnreadNotice,
  subscribeNoticeDismiss,
} from '@/utils/noticeModalStorage';
import s from './floatingBtn.module.scss';
import Command from '../command/Command';

type FloatingMenuItem = {
  id: string;
  label: string;
  href?: string;
  onClick?: () => void;
};
const TYPE_CALC_ITEM: FloatingMenuItem = {
  id: 'type-calc',
  label: '타입 계산기',
};

const TYPE_TABLE_ITEM: FloatingMenuItem = {
  id: 'type-table',
  label: '타입 상성표',
};

const TEAM_ITEM: FloatingMenuItem = {
  id: 'team',
  label: '팀',
};

const NATURE_ITEM: FloatingMenuItem = {
  id: 'nature',
  label: '성격',
};

const NOTICE_ITEM: FloatingMenuItem = {
  id: 'notice',
  label: '업데이트 안내',
};

function isMakeTeamPath(pathname: string): boolean {
  return pathname === '/make-team' || pathname.startsWith('/make-team/');
}

const FloatingBtn = () => {
  usePokemonTeamPersistHydrated();

  useEffect(() => {
    if (getCachedPokemonList().length > 0) return;
    fetchPokemonList().catch(() => {});
  }, []);

  const pathname = usePathname();
  const isMakeTeamPage = isMakeTeamPath(pathname ?? '');

  const menuItems = useMemo(
    () =>
      isMakeTeamPage
        ? [TYPE_CALC_ITEM, TYPE_TABLE_ITEM, NATURE_ITEM, NOTICE_ITEM]
        : [TYPE_CALC_ITEM, TYPE_TABLE_ITEM, TEAM_ITEM, NATURE_ITEM, NOTICE_ITEM],
    [isMakeTeamPage],
  );

  const isOpen = useFloatingBtnStore((state) => state.isOpen);
  const setIsOpen = useFloatingBtnStore((state) => state.setIsOpen);
  const searchBarFocused = useSearchBarFocusStore((state) => state.isFocused);
  const heldModifiers = useHeldModifiers();
  const shiftMenuOpen =
    heldModifiers.shift && !searchBarFocused;
  const menuOpen = isOpen || shiftMenuOpen;
  const [typeTableModalOpen, setTypeTableModalOpen] = useState(false);
  const [typeCalcModalOpen, setTypeCalcModalOpen] = useState(false);
  const [natureTableModalOpen, setNatureTableModalOpen] = useState(false);
  const teamModalOpen = useTeamModalStore((state) => state.isOpen);
  const setTeamModalOpen = useTeamModalStore((state) => state.setIsOpen);
  const setNoticeModalOpen = useNoticeModalStore((state) => state.setIsOpen);
  const showNoticeBadge = useSyncExternalStore(
    subscribeNoticeDismiss,
    () => hasUnreadNotice(CURRENT_NOTICE_VERSION),
    () => false,
  );
  const pendingModal = useSearchHistoryStore((state) => state.pendingModal);
  const consumePendingModal = useSearchHistoryStore(
    (state) => state.consumePendingModal,
  );
  const clearPendingItem = useItemPickStore((state) => state.clearPendingItem);
  const clearPendingPokemon = usePokemonPickStore((state) => state.clearPendingPokemon);
  const clearPendingMove = useMovePickStore((state) => state.clearPendingMove);
  const clearPendingNature = useNaturePickStore((state) => state.clearPendingNature);
  const clearPendingPochamsBuild = usePochamsPickStore(
    (state) => state.clearPendingBuild,
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const handleTeamModalOpenChange: React.Dispatch<
    React.SetStateAction<boolean>
  > = useCallback(
    (value) => {
      setTeamModalOpen((prev) => {
        const next = typeof value === 'function' ? value(prev) : value;
        if (!next) {
          clearPendingItem();
          clearPendingPokemon();
          clearPendingMove();
          clearPendingNature();
          clearPendingPochamsBuild();
        }
        return next;
      });
    },
    [
      setTeamModalOpen,
      clearPendingItem,
      clearPendingPokemon,
      clearPendingMove,
      clearPendingNature,
      clearPendingPochamsBuild,
    ],
  );

  useTypeTableModalShortcut(setTypeTableModalOpen);
  useTypeCalcModalShortcut(setTypeCalcModalOpen);
  useTeamModalShortcut(handleTeamModalOpenChange, !isMakeTeamPage);
  useNatureTableModalShortcut(setNatureTableModalOpen);

  useEffect(() => {
    if (!pendingModal) return;
    if (pendingModal === 'type-calc') setTypeCalcModalOpen(true);
    if (pendingModal === 'type-table') setTypeTableModalOpen(true);
    consumePendingModal();
  }, [pendingModal, consumePendingModal]);

  const handleOutOfClick = useCallback(() => {
    setIsOpen(false);
  }, [setIsOpen]);

  useOutOfClick(containerRef, handleOutOfClick);

  const handleItemClick = (item: FloatingMenuItem) => {
    if (item.id === 'type-table') {
      setTypeTableModalOpen(true);
    }
    if (item.id === 'type-calc') {
      setTypeCalcModalOpen(true);
    }
    if (item.id === 'team') {
      handleTeamModalOpenChange(true);
    }
    if (item.id === 'nature') {
      setNatureTableModalOpen(true);
    }
    if (item.id === 'notice') {
      setNoticeModalOpen(true);
    }
    item.onClick?.();
    setIsOpen(false);
  };

  return (
    <>
      {typeTableModalOpen && (
        <TypeTableModal setOnModal={setTypeTableModalOpen} dimClick />
      )}
      {typeCalcModalOpen && (
        <TypeCalcModal setOnModal={setTypeCalcModalOpen} dimClick />
      )}
      {teamModalOpen && (
        <TeamModal setOnModal={handleTeamModalOpenChange} dimClick />
      )}
      {natureTableModalOpen && (
        <NatureTableModal
          setOnModal={setNatureTableModalOpen}
          dimClick
          onPick={() => setNatureTableModalOpen(false)}
        />
      )}
      <div ref={containerRef} className={s.container}>
        <ul className={`${s.menuList} ${menuOpen ? s.menuListOpen : ''}`}>
          {menuItems.map((item, index) => (
            <li
              key={item.id}
              className={s.menuItem}
              style={{ transitionDelay: menuOpen ? `${index * 50}ms` : '0ms' }}
            >
              {item.href ? (
                <Link
                  href={item.href}
                  className={s.menuBtn}
                  onClick={() => handleItemClick(item)}
                >
                  {item.label}
                </Link>
              ) : (
                <button
                  type="button"
                  className={s.menuBtn}
                  onClick={() => handleItemClick(item)}
                >
                  {item.id === 'notice' && showNoticeBadge ? (
                    <span className={s.noticeBadge} aria-label="새 업데이트" />
                  ) : null}
                  {item.label}
                  {item.id === 'type-calc' && (
                    <Command shortcutId="modal-type-calc" />
                  )}
                  {item.id === 'type-table' && (
                    <Command shortcutId="modal-type-table" />
                  )}
                  {item.id === 'team' && <Command shortcutId="modal-team" />}
                  {item.id === 'nature' && (
                    <Command shortcutId="modal-nature" />
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>

        <button
          type="button"
          className={`${s.floatingBtn} ${menuOpen ? s.floatingBtnOpen : ''}`}
          aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={menuOpen}
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {showNoticeBadge ? (
            <span className={s.floatingNoticeBadge} aria-label="새 업데이트" />
          ) : null}
          <span className={s.icon} aria-hidden="true" />
        </button>
      </div>
    </>
  );
};

export default FloatingBtn;
