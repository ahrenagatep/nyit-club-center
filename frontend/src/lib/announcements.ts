/**
 * Club announcements: loading a club's list, who can manage them, and display helpers.
 * Shared by the list screen (club-announcements.tsx) and the form (club-announcement-form.tsx).
 */
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { ApiError, announcementsApi, type ApiAnnouncement } from '@/lib/api';
import { formatEventDate, formatEventTime } from '@/lib/events';
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';

/** Same caps the backend checks (TITLE_MAX / CONTENT_MAX in clubsController.js). */
export const ANNOUNCEMENT_LIMITS = { title: 200, content: 5000 } as const;

/**
 * Turns a ?clubId= param into a number, or null if it isn't a positive whole number.
 * The API 500s on ids like "abc", so bad links stop here instead of reaching it.
 */
export function parseId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 && Number.isSafeInteger(id) ? id : null;
}

/** "Jane Doe", or "@jane" if they have no name, or a fallback if the account is gone (LEFT JOIN nulls). */
export function posterName(a: ApiAnnouncement): string {
  const full = [a.first_name, a.last_name].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (a.username) return `@${a.username}`;
  return 'Former member';
}

/** "Dec 10 · 3:05 PM" in campus time; adds the year when it isn't this year. */
export function formatAnnouncementDate(iso: string): string {
  const date = formatEventDate(iso);
  const year = new Date(iso).getFullYear();
  const withYear = year !== new Date().getFullYear() ? `${date}, ${year}` : date;
  return `${withYear} · ${formatEventTime(iso)}`;
}

/** Turns an API error into a sentence for the screen. */
export function announcementError(error: unknown, action: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return `Your session has expired. Sign out and log in again to ${action}.`;
    if (error.status === 403) return 'Only club officers, the president, or an admin can do that.';
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/**
 * True if the signed-in user can post/edit/delete in this club: officer or president of it, or an admin.
 * UX only (hides buttons); the server checks the role again on every request.
 */
export function useCanManageAnnouncements(clubId: number | null): boolean {
  const { user } = useAuth();
  const { myClubs } = useAppState();
  if (!user || clubId === null) return false;
  if (user.role === 'admin') return true;
  const role = myClubs.find((c) => c.club_id === clubId)?.role;
  return role === 'officer' || role === 'president';
}

type ListState = {
  announcements: ApiAnnouncement[];
  loading: boolean;
  error: string | null;
  notFound: boolean;
};

/**
 * A club's announcements, newest first. Reloads every time the screen comes into focus,
 * so a post made on the form shows up as soon as you come back.
 */
export function useAnnouncements(clubId: number | null) {
  const [state, setState] = useState<ListState>({ announcements: [], loading: clubId !== null, error: null, notFound: false });
  // ignore answers from older loads if a newer one has started
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (clubId === null) return;
    const id = ++requestId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const rows = await announcementsApi.listForClub(clubId);
      if (id === requestId.current) setState({ announcements: rows, loading: false, error: null, notFound: false });
    } catch (error) {
      if (id !== requestId.current) return;
      const notFound = error instanceof ApiError && error.status === 404;
      setState((s) => ({ ...s, loading: false, notFound, error: notFound ? null : announcementError(error, 'see announcements') }));
    }
  }, [clubId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // drop one row right away after a delete (no need to refetch the whole list)
  const removeLocal = useCallback((announcementId: number) => {
    setState((s) => ({ ...s, announcements: s.announcements.filter((a) => a.announcement_id !== announcementId) }));
  }, []);

  return { ...state, reload, removeLocal };
}
