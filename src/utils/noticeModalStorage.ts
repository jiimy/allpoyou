const STORAGE_KEY = 'allpoyou:notice-dismissed-version';
const SESSION_KEY = 'allpoyou:notice-session-closed-version';

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribeNoticeDismiss(onStoreChange: () => void) {
  listeners.add(onStoreChange);

  const onStorage = (event: StorageEvent) => {
    if (
      event.key === STORAGE_KEY ||
      event.key === SESSION_KEY ||
      event.key === null
    ) {
      onStoreChange();
    }
  };

  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function isNoticeDismissed(version: string): boolean {
  if (typeof window === 'undefined') return true;

  try {
    return localStorage.getItem(STORAGE_KEY) === version;
  } catch {
    return false;
  }
}

/** 체크 없이 닫은 경우: 같은 탭/창 세션 동안만 숨김 */
export function isNoticeSessionClosed(version: string): boolean {
  if (typeof window === 'undefined') return true;

  try {
    return sessionStorage.getItem(SESSION_KEY) === version;
  } catch {
    return false;
  }
}

/** 자동 노출 억제 여부 (다음 업데이트까지 or 이번 세션) */
export function isNoticeHidden(version: string): boolean {
  return isNoticeDismissed(version) || isNoticeSessionClosed(version);
}

export function dismissNotice(version: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, version);
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  emit();
}

export function dismissNoticeForSession(version: string) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SESSION_KEY, version);
  } catch {
    // ignore
  }
  emit();
}

export function clearNoticeDismiss() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  emit();
}
