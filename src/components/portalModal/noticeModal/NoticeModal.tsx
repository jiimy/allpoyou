'use client';

import { useState, useSyncExternalStore } from 'react';

import ModalFrame from '@/components/portalModal/ModalFrame';
import { useNoticeModalStore } from '@/store/NoticeModalStore';
import {
  clearNoticeDismiss,
  dismissNotice,
  dismissNoticeForSession,
  isNoticeDismissed,
  isNoticeHidden,
  subscribeNoticeDismiss,
} from '@/utils/noticeModalStorage';

import s from './noticeModal.module.scss';

const CURRENT_UPDATE_VERSION = '2026-12-06';

const NoticeModal = () => {
  const storeOpen = useNoticeModalStore((state) => state.isOpen);
  const setStoreOpen = useNoticeModalStore((state) => state.setIsOpen);

  const noticeHidden = useSyncExternalStore(
    subscribeNoticeDismiss,
    () => isNoticeHidden(CURRENT_UPDATE_VERSION),
    () => true,
  );
  const storedDismissed = useSyncExternalStore(
    subscribeNoticeDismiss,
    () => isNoticeDismissed(CURRENT_UPDATE_VERSION),
    () => true,
  );

  const [hideUntilNextUpdate, setHideUntilNextUpdate] = useState(false);
  const [checkboxReady, setCheckboxReady] = useState(false);

  const autoOpen = !noticeHidden;
  const open = storeOpen || autoOpen;

  if (open && !checkboxReady) {
    setHideUntilNextUpdate(storedDismissed);
    setCheckboxReady(true);
  } else if (!open && checkboxReady) {
    setCheckboxReady(false);
  }

  const handleModalChange: React.Dispatch<React.SetStateAction<boolean>> = (
    value,
  ) => {
    const next = typeof value === 'function' ? value(true) : value;
    if (next) {
      setStoreOpen(true);
      return;
    }

    if (hideUntilNextUpdate) {
      dismissNotice(CURRENT_UPDATE_VERSION);
    } else {
      clearNoticeDismiss();
      dismissNoticeForSession(CURRENT_UPDATE_VERSION);
    }

    setStoreOpen(false);
  };

  if (!open) return null;

  return (
    <ModalFrame
      setOnModal={handleModalChange}
      isDim
      onClose
      dimClick
      className={s.noticeModal}
    >
      <div className={s.content}>
        <h2 className={s.title}>업데이트 안내</h2>

        <div className={s.currentSection}>
          26.12.06
          <ul className={s.list}>
            <li className={s.item}>
              포챔스 레귤레이션 M-D 데이터 반영
              <span className={s.subText}>
                - 입국된 포켓몬, 변경 및 추가된 특성, 입국된 도구, 변경된 기술이 반영
              </span>
            </li>
          </ul>
        </div>

        <details className={s.pastDetails}>
          <summary className={s.pastSummary}>지난 업데이트 내역</summary>
          <div className={s.pastBody}>
            26.11.29
            <ul className={s.list}>
              <li className={s.item}>
                도감 페이지 - 포켓몬 정보보기 팝업
                <span className={s.subText}>
                  - 종족값의 각 값(hp, 공격, 방어 등)을 선택 시 같은 값을 가진 포켓몬 목록을 보여줍니다.
                  <br />
                  (예: 리자몽 -&gt; hp선택(hp78) -&gt; 루차뷸, 리자몽, 모크나이퍼, 블레이범 등 출력)
                  <br />
                  <br />
                  - 특성 및 기술 선택시 각 페이지에서 검색되지 않고, 포켓몬 목록을 보여줍니다.
                  <br />
                  <br />
                  - 포켓몬 목록은 키보드의 q, e와 좌우 화살표 버튼 선택으로 이동할 수 있습니다.
                </span>
              </li>
            </ul>
            26.10.07
            <ul className={s.list}>
              <li className={s.item}>
                팀만들기 페이지
                <span className={s.subText}>
                  - 팀에 속한 포켓몬에 별명 추가 가능
                  <br />
                  - 파티 전체 약점 보완 (파티 전체에서 2배 피해를 보완), 파티 반감 보완 (파티 전체에서 0/0.5배로 받게 하기)
                </span>
              </li>
            </ul>
            26.10.03
            <ul className={s.list}>
              <li className={s.item}>
                도감 페이지에 기능 추가
                <span className={s.subText}>
                  - 여러 세대 검색 가능 ( 1세대 + 3세대 )
                  <br />
                  - 검색된 리스트에서 타입별로 필터링 추가
                </span>
              </li>
            </ul>
            26.09.28
            <ul className={s.list}>
              <li className={s.item}>
                사이드 메뉴에 검색 기록 추가
                <span className={s.subText}>
                  - 검색 기록 누르면 다시 실행
                </span>
              </li>
              <li className={s.item}>
                도감 페이지에서 포켓몬 즐겨찾기 추가
              </li>
              <li className={s.item}>
                특성 페이지에서 숨특 표시.
              </li>
            </ul>
            26.09.23
            <ul className={s.list}>
              <li className={s.item}>
                상세 검색 추가 (도감페이지(/pokedex))
                <span className={s.subText}>
                  -  전체~환상의 필터링 부분에 지외 기능추가(같은 버튼 클릭시 제외)
                  <br />
                  - 검색된 리스트 기준으로 각 값들을 오름차순 내림차순(공격, 방어 등)기능 및 중복 정렬 가능.
                  <br />
                  - 인피니티 퓨전 용도로 앞 타입, 뒷 타입 정렬 추가 (불/악, 악/불)
                  <br />
                  - 사이드메뉴가 추가되어 기존의 공통된 필터링을 관리 (메가진화제외, 거다이제외, 최종진화만)
                </span>
              </li>
              <li className={s.item}>
                타입계산기에 도감 추가
                <span className={s.subText}>
                  - 타입계산기 모달에서 타입을 선택후 e를 누르거나 버튼 클릭시 타입에 맞는 포켓몬 리스트 출력
                </span>
              </li>
            </ul>
            26.09.22
            <ul className={s.list}>
              <li className={s.item}>
                각종 편의성 추가
                <span className={s.subText}>
                  - 포켓몬 상세 정보에서 팀에 추가, 나무위키로 이동 기능
                  <br />
                  - 포켓몬 상세 정보에서 배울 수 있는 기술 정렬 (이름, 위력, 타입)
                  <br />
                  - 키보드의 shift 키 누를 시 플로팅 버튼이 열리고, 입력창에 포커스 시에는 기능하지 않음.
                  <br />
                  - 타입 계산기의 추천 포켓몬 정렬 (최종진화, 이름, 타입)
                </span>
              </li>
              <li className={s.item}>
                타입계산기에 도감 추가
                <span className={s.subText}>
                  - 타입계산기 모달에서 타입을 선택후 e를 누르거나 버튼 클릭시 타입에 맞는 포켓몬 리스트 출력
                </span>
              </li>
            </ul>
            26.09.21
            <ul className={s.list}>
              <li className={s.item}>
                포챔스 레귤레이션 M-C 랭킹 반영
                <span className={s.subText}>
                  - 레귤레이션 M-C에 추가된 포켓몬 기준의 랭킹 데이터 반영.
                  <br />
                  - 변경된 기술 및 도구는 추후 반영.
                </span>
              </li>
              <li className={s.item}>
                타입계산기에 도감 추가
                <span className={s.subText}>
                  - 타입계산기 모달에서 타입을 선택후 e를 누르거나 버튼 클릭시 타입에 맞는 포켓몬 리스트 출력
                </span>
              </li>
            </ul>
            26.08.18
            <ul className={s.list}>
              <li className={s.item}>
                포챔스에서 사용가능한 도구 추가.
                <span className={s.subText}>
                  - 포챔스데이터 상태일때 도구 페이지에서 지참/전투 탭에 추가.
                </span>
              </li>
            </ul>
            26.08.03
            <ul className={s.list}>
              <li className={s.item}>
                타입 상성 추천의 n번째 포켓몬 선택의 각 항목에서 바로 팀에서 제거하는 기능 추가.
                <span className={s.subText}>
                  - 위로 올라가지 않고도 팀에서 포켓몬 제거 가능.
                </span>
              </li>
              <li className={s.item}>
                2타입 상성 추천시 현재 포켓몬이 아닌 파티 전체의 타입으로도 추천할수있게 추가.
                <span className={s.subText}>
                  - (물라오스 - 팬텀 - 오롱털 순서일때 오롱털의 추천 상성 타입이 땅, 불꽃뿐이라 포켓몬 추천 범위가 좁아 파티 전체까지 확장할수있게)
                </span>
              </li>
              <li className={s.item}>
                타입 상성표에서 공격 상성 추가
              </li>
            </ul>
            26.07.29
            <ul className={s.list}>
              <li className={s.item}>
                포챔스 배울 수 있는 기술 반영
                <span className={s.subText}>
                  - &quot;기술&quot; 페이지에서 포챔스 기준으로 기술을 검색하고 배울수있는 기술을 검색할 수 있습니다.
                </span>
              </li>
            </ul>
            26.07.27
            <ul className={s.list}>
              <li className={s.item}>
                포챔스 랭킹 데이터 반영
              </li>
            </ul>
            26.07.22
            <ul className={s.list}>
              <li className={s.item}>
                포챔스 데이터 팀에 추가 기능 추가
                <span className={s.subText}>
                  - 포챔스 데이터 검색 후 상세 스탯을 선택후 팀에 추가 기능 추가.
                </span>
              </li>
            </ul>
            26.07.20
            <ul className={s.list}>
              <li className={s.item}>
                우측 상단에 포챔스데이터를 가져오는 기능 추가.
                <span className={s.subText}>
                  - 메인메뉴에서 포켓몬 이름 검색시 포챔스 데이터 기준으로              배틀데이터 제공
                </span>
              </li>
            </ul>
          </div>
        </details>

        <div className={s.footer}>
          <label className={s.checkbox}>
            <input
              type="checkbox"
              className={s.checkboxInput}
              checked={hideUntilNextUpdate}
              onChange={(event) =>
                setHideUntilNextUpdate(event.target.checked)
              }
            />
            <span>다음 업데이트 전까지 보지 않기</span>
          </label>
        </div>
      </div>
    </ModalFrame>
  );
};

export default NoticeModal;
