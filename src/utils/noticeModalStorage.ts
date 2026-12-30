const STORAGE_KEY = 'allpoyou:notice-dismissed-version';

/** 업데이트 안내 버전. 바꾸면 플로팅 버튼에 빨간 점이 다시 표시됩니다. */
export const CURRENT_NOTICE_VERSION = '2026-12-06';

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeNoticeDismiss(onStoreChange: () => void) {
  listeners.add(onStoreChange);

  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      onStoreChange();
    }
  };

  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** 해당 버전 안내를 이미 확인했는지 */
export function isNoticeDismissed(version: string): boolean {
  if (typeof window === 'undefined') return true;

  try {
    return localStorage.getItem(STORAGE_KEY) === version;
  } catch {
    return false;
  }
}

/** 새 업데이트 안내가 있는지 (빨간 점 표시용) */
export function hasUnreadNotice(version = CURRENT_NOTICE_VERSION): boolean {
  return !isNoticeDismissed(version);
}

/** 안내를 확인함으로 표시 (빨간 점 제거) */
export function dismissNotice(version: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, version);
  emit();
}

export function clearNoticeDismiss() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  emit();
}
