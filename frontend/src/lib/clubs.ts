// fetches the club list from the backend (GET /clubs) for Explore and Home.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, useEffect } from 'react';

import { ApiError, clubsApi, type ApiClub } from './api';
import type { IconName } from '@/components/app-icon';

export const CATEGORIES = ['Academic', 'Sports', 'Arts', 'Tech', 'Social'] as const;
export type Category = (typeof CATEGORIES)[number];

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

// type definition , this is what Club objects should look like for the frontend to properly display it
export type Club = {
  club_id: number;
  name: string;
  description: string;
  category: Category;
  icon: IconName; // the club's picture (components/app-icon.tsx), picked from its category
  member_count: number;
  loaded_at: number; // when this row came from the server (ms), so a newer count can win (useAppState().memberCount)
};

// translates the category into the club's picture for the frontend
const CATEGORY_ICON: Record<Category, IconName> = {
  Academic: 'books',
  Sports: 'basketball',
  Arts: 'palette',
  Tech: 'laptop',
  Social: 'party',
};
// converts each database row into Club shape as defined above (see type definition)
export function toClub(row: ApiClub): Club {
  const category: Category = isCategory(row.category) ? row.category : 'Social';

  return {
    club_id: row.club_id,
    name: row.name,
    description: row.description ?? '',
    category,
    icon: CATEGORY_ICON[category],
    member_count: row.member_count,
    loaded_at: Date.now(),
  };
}

// loads the club list from the backend (GET /clubs) for Explore and Home tab
export function useClubs() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // run every time the screen comes into view
  useFocusEffect(
    useCallback(() => {
      clubsApi
        .list()
        .then((rows) => {
          setClubs(rows.map(toClub));
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load clubs.'))
        .finally(() => setLoading(false));
    }, []),
  );

  return { clubs, loading, error };
}

// loads one club from the backend (GET /clubs/:id) for the club page
export function useClub(id: number) {
  const [club, setClub] = useState<Club | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    clubsApi
      .get(id)
      .then((row) => setClub(toClub(row)))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load club.'))
      .finally(() => setLoading(false));
  }, [id]);

  return { club, loading, error };
}

// a Club plus the logged-in user's role in it (from GET /users/me/memberships)
export type MyClub = Club & { role: 'member' | 'officer' | 'president' };

export type ClubRole = MyClub['role'];

// "member" -> "Member", for the role line under a club you're in
export function roleLabel(role: ClubRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

// name/description search + optional category, done on the phone (same matching as GET /clubs?search=&category=)
export function searchClubs(query: string, category: Category | null, clubs: Club[]): Club[] {
  const q = query.trim().toLowerCase();
  return clubs.filter((club) => {
    const matchesCategory = category === null || club.category === category;
    const matchesQuery =
      q === '' || club.name.toLowerCase().includes(q) || club.description.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });
}

// Trending: the most members first; ties go to the newer club (higher id)
export function trendingClubs(clubs: Club[], count: (club: Club) => number, limit = 5): Club[] {
  return [...clubs]
    .sort((a, b) => count(b) - count(a) || b.club_id - a.club_id)
    .slice(0, limit);
}

// Recommended: clubs you haven't joined. Ones in the same categories as your clubs
// come first, then the rest; each group by member count (ties to the newer club).
export function recommendedClubs(
  clubs: Club[],
  joinedIds: number[],
  myCategories: Category[],
  count: (club: Club) => number,
  limit = 3,
): Club[] {
  const likes = (club: Club) => (myCategories.includes(club.category) ? 1 : 0);
  return clubs
    .filter((club) => !joinedIds.includes(club.club_id))
    .sort((a, b) => likes(b) - likes(a) || count(b) - count(a) || b.club_id - a.club_id)
    .slice(0, limit);
}
