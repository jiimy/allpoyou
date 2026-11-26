'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

function toHref(pathname: string, qs: string): string {
  return qs ? `${pathname}?${qs}` : pathname;
}

function locationQueryString(): string {
  if (typeof window === 'undefined') return '';
  return window.location.search.startsWith('?')
    ? window.location.search.slice(1)
    : window.location.search;
}

function currentLocationHref(): string {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Next App Router에서 쿼리가 있는 URL로 하드 로드/새로고침 후
 * router.replace·push가 기존 쿼리로만 고정되는 경우가 있어,
 * 로컬 쿼리 미러 + history 직접 동기화로 UI가 항상 갱신되게 합니다.
 */
export function useUrlQueryParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();

  const [paramsOverride, setParamsOverride] = useState<string | null>(null);
  const overrideRef = useRef<string | null>(null);
  const prevSearchParamsKeyRef = useRef<string | null>(null);
  overrideRef.current = paramsOverride;

  useEffect(() => {
    const prev = prevSearchParamsKeyRef.current;

    if (prev === null) {
      prevSearchParamsKeyRef.current = searchParamsKey;
      const fromWindow = locationQueryString();
      // history로만 맞춰 둔 쿼리가 Next searchParams보다 앞서 있으면 주소 우선
      if (fromWindow !== searchParamsKey) {
        setParamsOverride(fromWindow);
      }
      return;
    }

    if (prev === searchParamsKey) return;

    prevSearchParamsKeyRef.current = searchParamsKey;
    // Next searchParams가 실제로 바뀌면 라우터 쪽을 신뢰하고 override 해제
    setParamsOverride(null);
  }, [searchParamsKey]);

  const effectiveKey = paramsOverride ?? searchParamsKey;
  const effectiveSearchParams = useMemo(
    () => new URLSearchParams(effectiveKey),
    [effectiveKey],
  );

  const syncHistory = useCallback((href: string, method: 'push' | 'replace') => {
    if (typeof window === 'undefined') return;

    const apply = () => {
      if (currentLocationHref() === href) return;
      const state = window.history.state ?? {};
      if (method === 'push') {
        window.history.pushState(state, '', href);
      } else {
        window.history.replaceState(state, '', href);
      }
    };

    // router.* 가 늦게 예전 URL로 덮어쓰는 경우 대비
    apply();
    queueMicrotask(apply);
    requestAnimationFrame(apply);
  }, []);

  const applyParams = useCallback(
    (
      updates: Record<string, string | null | undefined>,
      method: 'push' | 'replace',
    ) => {
      const base = overrideRef.current ?? searchParamsKey;
      const next = new URLSearchParams(base);

      for (const [key, value] of Object.entries(updates)) {
        if (value == null || value === '') {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }

      const qs = next.toString();
      const href = toHref(pathname, qs);

      // UI는 Next 라우터 성공 여부와 무관하게 즉시 반영
      setParamsOverride(qs);

      const navigate = method === 'push' ? router.push : router.replace;
      navigate(href, { scroll: false });
      syncHistory(href, method);
    },
    [pathname, router, searchParamsKey, syncHistory],
  );

  const replaceParams = useCallback(
    (updates: Record<string, string | null | undefined>) => {
      applyParams(updates, 'replace');
    },
    [applyParams],
  );

  const pushParams = useCallback(
    (updates: Record<string, string | null | undefined>) => {
      applyParams(updates, 'push');
    },
    [applyParams],
  );

  const getParam = useCallback(
    (key: string) => effectiveSearchParams.get(key),
    [effectiveSearchParams],
  );

  const parseIntParam = useCallback(
    (key: string): number | null => {
      const raw = effectiveSearchParams.get(key);
      if (!raw) return null;
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) ? parsed : null;
    },
    [effectiveSearchParams],
  );

  return {
    searchParams: effectiveSearchParams,
    replaceParams,
    pushParams,
    getParam,
    parseIntParam,
  };
}
