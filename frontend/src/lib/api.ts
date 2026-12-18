/**
 * Small client for the Express API.
 *
 * Where requests go (decided once at startup, see pickApiUrl):
 * 1. EXPO_PUBLIC_API_URL, if set. Always wins; use it for the deployed API
 *    (e.g. https://<api>.onrender.com) and for tunnels. See .env.example.
 * 2. Web: the host the page was loaded from, port 3000 (localhost on desktop,
 *    the computer's LAN IP when opened from a phone's browser).
 * 3. iOS/Android in development: the host the app loaded its code from
 *    (Expo's hostUri, e.g. 192.168.1.20), port 3000. With `expo start --localhost`,
 *    an Android emulator uses 10.0.2.2 (its alias for the computer) and a phone on
 *    USB uses localhost, which `adb reverse` forwards (npm run android:usb).
 * A release build without EXPO_PUBLIC_API_URL has no way to find the server,
 * so always set it for production builds.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

const API_PORT = 3000;
const REQUEST_TIMEOUT_MS = 15000;
/** Requests that send an email (signup, resend, reset) wait on the mail server, so give them longer. */
const EMAIL_REQUEST_TIMEOUT_MS = 30000;

/** Expo's tunnel (exp.direct / ngrok) and VS Code port forwarding (devtunnels.ms). */
const TUNNEL_HOST = /\.exp\.direct$|ngrok|\.devtunnels\.ms$/i;

type ApiUrlChoice = {
  url: string;
  /** Short description of how the URL was chosen, for the dev log. */
  source: string;
  /** Set when the chosen URL probably won't work. */
  warning?: string;
};

/** Pure so it can be unit-tested for every platform without a device. */
export function pickApiUrl(input: {
  envUrl?: string;
  platform: string;
  /** Expo dev server address the app loaded from, e.g. "192.168.1.20:8081". Dev only. */
  hostUri?: string;
  /** window.location.hostname on web. */
  webHostname?: string;
  /** false on emulators/simulators (expo-device). */
  isDevice?: boolean;
}): ApiUrlChoice {
  const envUrl = input.envUrl?.trim();
  if (envUrl) {
    return { url: envUrl.replace(/\/+$/, ''), source: 'EXPO_PUBLIC_API_URL' };
  }

  if (input.platform === 'web') {
    const host = input.webHostname || 'localhost';
    if (TUNNEL_HOST.test(host)) return tunnelFallback();
    return { url: `http://${host}:${API_PORT}`, source: 'web page host' };
  }

  // "192.168.1.20:8081" or "abc-anonymous-8081.exp.direct" → host part only
  const host = input.hostUri?.split('/')[0].split(':')[0];
  if (!host) {
    return {
      url: `http://localhost:${API_PORT}`,
      source: 'fallback',
      warning: 'No API address available. Set EXPO_PUBLIC_API_URL (required for release builds).',
    };
  }

  if (host === 'localhost' || host === '127.0.0.1') {
    if (input.platform === 'android' && input.isDevice) {
      return { url: `http://localhost:${API_PORT}`, source: 'Expo dev server (localhost, USB via adb reverse)' };
    }
    if (input.platform === 'android') {
      return { url: `http://10.0.2.2:${API_PORT}`, source: 'Expo dev server (localhost, emulator)' };
    }
    return { url: `http://localhost:${API_PORT}`, source: 'Expo dev server (localhost)' };
  }

  if (TUNNEL_HOST.test(host)) return tunnelFallback();

  return { url: `http://${host}:${API_PORT}`, source: 'Expo dev server host' };
}

// A tunnel only forwards the dev server, not the backend on port 3000.
function tunnelFallback(): ApiUrlChoice {
  return {
    url: `http://localhost:${API_PORT}`,
    source: 'fallback (tunnel)',
    warning:
      'Tunnels only forward the Expo dev server. Set EXPO_PUBLIC_API_URL to an address the phone can reach for the backend.',
  };
}

const apiUrlChoice = pickApiUrl({
  envUrl: process.env.EXPO_PUBLIC_API_URL,
  platform: Platform.OS,
  hostUri: Constants.expoConfig?.hostUri,
  webHostname: typeof window !== 'undefined' ? window.location?.hostname : undefined,
  isDevice: Device.isDevice,
});

export const API_URL = apiUrlChoice.url;

/**
 * VS Code port forwarding (Microsoft dev tunnels) shows a one-time warning page
 * to browsers instead of passing the request on; this header skips it.
 */
const isDevTunnel = /\.devtunnels\.ms(?::\d+)?$/i.test(API_URL.split('/')[2] ?? '');

if (__DEV__ && typeof window !== 'undefined') {
  console.log(`[api] Using ${API_URL} (${apiUrlChoice.source})`);
  if (apiUrlChoice.warning) console.warn(`[api] ${apiUrlChoice.warning}`);
}

/**
 * Thrown for any failed request. `status` is 0 when no response came back;
 * `code` then says whether the server was unreachable or too slow.
 */
export class ApiError extends Error {
  status: number;
  code?: 'NETWORK' | 'TIMEOUT';

  constructor(status: number, message: string, code?: 'NETWORK' | 'TIMEOUT') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** In development, name the address so a screenshot shows where the app was trying to connect. */
const serverLabel = __DEV__ ? `the server at ${API_URL}` : 'the server';

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Supabase access token for protected routes. */
  token?: string;
  timeoutMs?: number;
  rawBody?: Blob; // image/file sent as-is , not json
  contentType?: string; // required when rawBody is used
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, timeoutMs = REQUEST_TIMEOUT_MS, rawBody, contentType } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(rawBody
          ? contentType && { 'Content-Type': contentType }
          : body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(isDevTunnel && { 'X-Tunnel-Skip-AntiPhishing-Page': 'true' }),
      },
      body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: controller.signal,
    });
  } catch {
    if (timedOut) {
      throw new ApiError(
        0,
        `${serverLabel[0].toUpperCase()}${serverLabel.slice(1)} is taking too long to respond. Please try again.`,
        'TIMEOUT',
      );
    }
    throw new ApiError(
      0,
      `Can't reach ${serverLabel}. Check your connection and try again.`,
      'NETWORK',
    );
  } finally {
    clearTimeout(timeout);
  }

  // The API always answers with JSON; fall back to an empty object if it doesn't.
  const data: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }

  return data as T;
}

// ---------- Auth (/auth) ----------

/** Row from the local users table, as returned by /auth/register, /auth/login, and /users/me. */
export type AuthUser = {
  user_id?: number;
  auth_user_id?: string;
  nyit_email: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  role: 'student' | 'moderator' | 'admin';
  /** Edited from Profile (PATCH /users/me); null until set. Missing from sessions saved before these existed. */
  major?: string | null;
  school_year?: SchoolYear | null;
  bio?: string | null;
  // picture URL (Supabase Storage, PR #53). the API already sends it; the type just didn't list it. null = no picture
  profile_image?: string | null;
};

/** Allowed school_year values (sql/011, PATCH /users/me). */
export const SCHOOL_YEARS = ['Freshman', 'Sophomore', 'Junior', 'Senior'] as const;
export type SchoolYear = (typeof SCHOOL_YEARS)[number];

/** Limits shared with the API and sql/011. */
export const PROFILE_LIMITS = { major: 80, bio: 200 } as const;

export type AuthSession = {
  access_token: string;
  refresh_token: string;
  /** Unix time in seconds. */
  expires_at: number;
  token_type: string;
};

export type AuthResponse = {
  message: string;
  user: AuthUser;
  /** null after register when the email still has to be confirmed. */
  session: AuthSession | null;
};

export type RegisterInput = {
  nyit_email: string;
  password: string;
  username: string;
  first_name: string;
  last_name: string;
};

export const authApi = {
  register: (input: RegisterInput) =>
    apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: input,
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
    }),

  login: (nyit_email: string, password: string) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: { nyit_email, password } }),

  resendVerification: (nyit_email: string) =>
    apiRequest<{ message: string }>('/auth/resend', {
      method: 'POST',
      body: { nyit_email },
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
    }),

  /** Emails a reset code. Same answer whether or not the account exists. */
  forgotPassword: (nyit_email: string) =>
    apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { nyit_email },
      timeoutMs: EMAIL_REQUEST_TIMEOUT_MS,
    }),

  /** Sets a new password using the emailed code; signs the account out everywhere. */
  resetPassword: (nyit_email: string, token: string, new_password: string) =>
    apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: { nyit_email, token, new_password },
    }),
};

// ---------- Users (/users) ----------

/** Fields a user can change about themselves. Omitted fields stay the same; "" or null clears one. */
export type ProfileUpdate = {
  major?: string | null;
  school_year?: SchoolYear | null;
  bio?: string | null;
};

export const usersApi = {
  /** The signed-in user's row, e.g. to pick up edits made on another device. */
  me: (token: string) => apiRequest<{ user: AuthUser }>('/users/me', { token }),

  updateMe: (token: string, update: ProfileUpdate) =>
    apiRequest<{ message: string; user: AuthUser }>('/users/me', {
      method: 'PATCH',
      body: update,
      token,
    }),

  /** Other students whose name or username contains `q` (2–50 chars), up to 20, never yourself. */
  search: (token: string, q: string) =>
    apiRequest<{ users: UserSearchResult[] }>(`/users/search?q=${encodeURIComponent(q)}`, { token }),

  /** another student's public profile , including the clubs they are a member of */
  get: (token: string, userId: number) =>
    apiRequest<UserProfile>(`/users/${userId}`, { token }),
  
  uploadAvatar: (token: string, image: Blob) =>
    apiRequest<{ message: string; user: AuthUser }>('/users/me/avatar', {
      method: 'PUT',
      token,
      rawBody: image,
      contentType: image.type,
      timeoutMs: 30000, // uploads are slower than normal calls
    }),

  removeAvatar: (token: string) =>
    apiRequest<{ message: string; user: AuthUser }>('/users/me/avatar', { method: 'DELETE', token }),
};

/** A student found by GET /users/search (public fields only; no email). */
export type UserSearchResult = {
  user_id: number;
  username: string;
  first_name: string;
  last_name: string;
  major: string | null;
  school_year: SchoolYear | null;
  profile_image: string | null;
};

/** Another student's public profile, from GET /users/:id. */
export type UserProfile = {
  user: UserSearchResult & { bio: string | null; kudos: number };
  clubs: {
    club_id: number;
    name: string;
    category: string | null;
    member_count: number;
    role: 'member' | 'officer' | 'president';
  }[]; // array of clubs the user is a member of
};

/** Same limits the backend checks in GET /users/search. */
export const USER_SEARCH_LENGTH = { min: 2, max: 50 } as const;

// ---------- Clubs (/clubs) ----------

export type ApiClub = {
  club_id: number;
  president_id: number;
  name: string;
  description: string;
  category: string | null;
  created_at: string;
  member_count: number;
};

export type ApiMembership = ApiClub & {
  role: 'member' | 'officer' | 'president';
};

export type ClubMember = {
  user_id: number;
  username: string;
  first_name: string | null;
  last_name: string | null;
  profile_image: string | null;
  role: 'member' | 'officer' | 'president';
  joined_at: string;
};

export const clubsApi = {
  list: () => apiRequest<ApiClub[]>('/clubs'),
  get: (id: number) => apiRequest<ApiClub>(`/clubs/${id}`),
  join: (id: number, token: string) =>
    apiRequest<unknown>(`/clubs/${id}/join`, { method: 'POST', token }),
  leave: (id: number, token: string) =>
    apiRequest<unknown>(`/clubs/${id}/join`, { method: 'DELETE', token }),
  listMembers: (id: number, token: string) =>
    apiRequest<{ members: ClubMember[] }>(`/clubs/${id}/members`, { token }),
  transfer: (id: number, newPresidentId: number, token: string) =>
    apiRequest<{ message: string }>(`/clubs/${id}/transfer`, { method: 'POST', body: { new_president_id: newPresidentId }, token }),
  //admin only: can delete a club
  remove: (id: number, token: string) =>
    apiRequest<unknown>(`/clubs/${id}`, { method: 'DELETE', token}),
};

//------Club Chat--------
// a club's group chat. only the club's members (any role) or an admin can read or send;
// anyone else gets 403, and 404 if the club doesn't exist.

/** One message in a club's group chat, from GET /clubs/:id/messages (sender details included). */
export type ClubMessage = {
  message_id: number;
  club_id: number;
  sender_id: number;
  content: string;
  sent_at: string; // ISO timestamp
  // the sender's public details (null if their account was deleted)
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  profile_image: string | null;
};

/** What POST /clubs/:id/messages sends back: the saved message, without the sender details. */
export type SentClubMessage = Pick<ClubMessage, 'message_id' | 'club_id' | 'sender_id' | 'content' | 'sent_at'>;

/** Same cap the backend checks (MESSAGE_MAX in clubsController.js). */
export const CLUB_MESSAGE_MAX_LENGTH = 2000;

export const clubMessagesApi = {
  /** The club's whole chat, oldest first (no paging yet). */
  list: (token: string, clubId: number) =>
    apiRequest<{ messages: ClubMessage[] }>(`/clubs/${clubId}/messages`, { token }),

  /** Posts a message as the signed-in user (the server takes the sender from the token). */
  send: (token: string, clubId: number, content: string) =>
    apiRequest<SentClubMessage>(`/clubs/${clubId}/messages`, { method: 'POST', body: { content }, token }),
};

//------Club Requests--------
// a student asks the admin for a new club; an admin approves or rejects it

export type ClubRequestInput = { name: string; description: string; category: string };

// One club request, plus who asked. 
export type ApiClubRequest = {
  request_id: number;
  requester_id: number;
  name: string;
  description: string;
  category: string | null;
  created_at: string;
  requester_first_name: string | null;
  requester_last_name: string | null;
  requester_username: string | null;
  requester_email: string | null;
};

export const clubRequestsApi = {
  //sends the club to an admin for approval
  create: (token: string, body: ClubRequestInput) =>
    apiRequest<{ request_id: number; name: string }>('/clubs/requests', {
      method: 'POST',
      token,
      body,
    }),

  // ----- admin only (the backend checks the role too) -----
  //The requests waiting for review, oldest first. 
  pending: (token: string) => apiRequest<ApiClubRequest[]>('/clubs/requests', { token }),
  // The club goes live and the student becomes president. 
  approve: (id: number, token: string) =>
    apiRequest<unknown>(`/clubs/requests/${id}/approve`, { method: 'POST', token }),
  // The student sees the reason and can try again. 
  reject: (id: number, token: string, reason?: string) =>
    apiRequest<unknown>(`/clubs/requests/${id}`, { method: 'DELETE', token, body: reason ? { reason } : undefined }),
};

export const membershipsApi = {
  // the logged in user's clubs, each w/ their role
  mine: (token: string) => apiRequest<ApiMembership[]>('/users/me/memberships', { token })
};

// ---------- Events (/events) ----------

/** Row from GET /events, /events/:id, /users/me/events. `category` falls back to the club's. */
export type ApiEvent = {
  event_id: number;
  club_id: number;
  club_name: string;
  title: string;
  description: string | null;
  event_date: string;
  ends_at: string | null;
  location: string | null;
  category: string | null;
  attendee_count: number;
  created_at: string;
};

/** Body for creating/editing an event. Dates are ISO with a zone; null clears an optional field
 *  (category null = use the club's category). */
export type EventInput = {
  title: string;
  event_date: string;
  ends_at?: string | null;
  location?: string | null;
  description?: string | null;
  category?: string | null;
};

/** No from/to: upcoming only. from + to (ISO, ≤ 93 days apart): that range, past events included. */
export type EventQuery = { from?: string; to?: string; club_id?: number; limit?: number };

export type RsvpResult = { event_id: number; going: boolean; attendee_count: number };

export const eventsApi = {
  list: (query: EventQuery = {}) => {
    // only the params that are set, URL-encoded (ISO dates contain ":" and "+")
    const params = Object.entries(query)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
      .join('&');
    return apiRequest<{ events: ApiEvent[] }>(`/events${params ? `?${params}` : ''}`);
  },
  get: (id: number) => apiRequest<{ event: ApiEvent }>(`/events/${id}`),
  /** RSVP / cancel; both are safe to repeat and return the new count. 409 once the event has ended. */
  rsvp: (id: number, token: string) =>
    apiRequest<RsvpResult>(`/events/${id}/rsvp`, { method: 'POST', token }),
  cancelRsvp: (id: number, token: string) =>
    apiRequest<RsvpResult>(`/events/${id}/rsvp`, { method: 'DELETE', token }),
  /** The signed-in user's upcoming RSVP'd events. */
  mine: (token: string) => apiRequest<{ events: ApiEvent[] }>('/users/me/events', { token }),
  // create/edit/delete: officer or president of the club, or an admin (the server checks)
  create: (clubId: number, input: EventInput, token: string) =>
    apiRequest<{ event: ApiEvent }>(`/clubs/${clubId}/events`, { method: 'POST', body: input, token }),
  /** PUT only changes the fields you send; the form sends all of them */
  update: (clubId: number, eventId: number, input: Partial<EventInput>, token: string) =>
    apiRequest<{ event: ApiEvent }>(`/clubs/${clubId}/events/${eventId}`, { method: 'PUT', body: input, token }),
  /** its RSVPs are deleted with it */
  remove: (clubId: number, eventId: number, token: string) =>
    apiRequest<{ message: string; event_id: number }>(`/clubs/${clubId}/events/${eventId}`, { method: 'DELETE', token }),
};

// ---------- Skill Exchange (/skill-exchange) ----------

export type SkillKind = 'request' | 'offer';
export type RequestStatus = 'open' | 'closed' | 'complete';
export type OfferStatus = 'available' | 'unavailable';
export type SkillStatus = RequestStatus | OfferStatus;
export type SkillSort = 'newest' | 'oldest' | 'soonest';

/** A time the poster is available (offers) or needs help by (requests). ISO 8601. */
export type SkillSlot = { slot_id?: number; starts_at: string; ends_at: string };

export type SkillAuthor = {
  user_id: number;
  username: string;
  first_name: string;
  last_name: string;
  nyit_email: string;
  /** Requests and offers this person has fulfilled. */
  kudos: number;
};

export type SkillPost = {
  post_id: number;
  kind: SkillKind;
  title: string;
  description: string;
  extras: string | null;
  location: string | null;
  location_flexible: boolean;
  status: SkillStatus;
  created_at: string;
  updated_at: string;
  author: SkillAuthor;
  tags: string[];
  comment_count: number;
  /** The next (up to) 3 dates that haven't ended, soonest first. */
  upcoming_slots: SkillSlot[];
  /** How many dates haven't ended yet in all. */
  upcoming_slot_count: number;
  is_owner: boolean;
  /** Only on a single post (GET /skill-exchange/posts/:id, create, update). */
  slots?: SkillSlot[];
  /** Offers, GET /skill-exchange/posts/:id: times already booked (no names). */
  busy?: SkillSlot[];
  /** GET /skill-exchange/posts/:id: the viewer's pending or accepted response, or null. */
  my_engagement?: MyEngagement | null;
};

export type EngagementStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'completed';

export type MyEngagement = {
  engagement_id: number;
  status: 'pending' | 'accepted';
  starts_at: string;
  ends_at: string;
  location: string | null;
};

export type SkillTagGroup = { name: string; tags: string[] };

export type SkillPostQuery = {
  kind: SkillKind;
  q?: string;
  tags?: string[];
  status?: SkillStatus;
  mine?: boolean;
  sort?: SkillSort;
  limit?: number;
  offset?: number;
};

export type NewSkillPost = {
  kind: SkillKind;
  title: string;
  description: string;
  extras?: string | null;
  location?: string | null;
  location_flexible?: boolean;
  tags: string[];
  slots: SkillSlot[];
};

/** Title, location, and dates are locked after posting; status is offers only. */
export type SkillPostUpdate = {
  description?: string;
  extras?: string | null;
  tags?: string[];
  status?: OfferStatus;
};

/** Same limits as the API and sql/013. */
export const SKILL_LIMITS = {
  title: 100,
  description: 2000,
  extras: 500,
  location: 150,
  tag: 30,
  tags: 10,
  slots: 100,
} as const;

function skillQueryString(query: SkillPostQuery): string {
  const params: string[] = [`kind=${query.kind}`];
  const add = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== '') params.push(`${key}=${encodeURIComponent(value)}`);
  };
  add('q', query.q?.trim());
  add('tags', query.tags?.length ? query.tags.join(',') : undefined);
  add('status', query.status);
  add('mine', query.mine ? 'true' : undefined);
  add('sort', query.sort);
  add('limit', query.limit);
  add('offset', query.offset);
  return params.join('&');
}

export const skillApi = {
  tags: (token: string) => apiRequest<{ groups: SkillTagGroup[] }>('/skill-exchange/tags', { token }),

  list: (token: string, query: SkillPostQuery) =>
    apiRequest<{ posts: SkillPost[]; limit: number; offset: number; has_more: boolean }>(
      `/skill-exchange/posts?${skillQueryString(query)}`,
      { token },
    ),

  get: (token: string, postId: number) =>
    apiRequest<{ post: SkillPost }>(`/skill-exchange/posts/${postId}`, { token }),

  create: (token: string, post: NewSkillPost) =>
    apiRequest<{ message: string; post: SkillPost }>('/skill-exchange/posts', {
      method: 'POST',
      body: post,
      token,
    }),

  update: (token: string, postId: number, update: SkillPostUpdate) =>
    apiRequest<{ message: string; post: SkillPost }>(`/skill-exchange/posts/${postId}`, {
      method: 'PATCH',
      body: update,
      token,
    }),

  remove: (token: string, postId: number) =>
    apiRequest<{ message: string; post_id: number }>(`/skill-exchange/posts/${postId}`, {
      method: 'DELETE',
      token,
    }),

  summary: (token: string) => apiRequest<SkillSummary>('/skill-exchange/summary', { token }),
};

export type SkillComment = {
  comment_id: number;
  post_id: number;
  /** Set on the poster's replies; replies are one level deep. */
  parent_comment_id: number | null;
  body: string;
  created_at: string;
  author: SkillAuthor;
  is_mine: boolean;
};

export const COMMENT_MAX_LENGTH = 1000;

export const skillCommentsApi = {
  list: (token: string, postId: number) =>
    apiRequest<{ comments: SkillComment[] }>(`/skill-exchange/posts/${postId}/comments`, { token }),

  /** parentCommentId: only the post's owner can reply to a (top-level) comment. */
  add: (token: string, postId: number, body: string, parentCommentId?: number) =>
    apiRequest<{ message: string; comment: SkillComment }>(`/skill-exchange/posts/${postId}/comments`, {
      method: 'POST',
      body: { body, ...(parentCommentId && { parent_comment_id: parentCommentId }) },
      token,
    }),

  remove: (token: string, commentId: number) =>
    apiRequest<{ message: string; comment_id: number }>(`/skill-exchange/comments/${commentId}`, {
      method: 'DELETE',
      token,
    }),
};

// ---------- Notifications (/notifications) ----------

export type NotificationType =
  | 'general'
  | 'event_reminder'
  | 'announcement'
  | 'message_alert'
  | 'skill_comment'
  | 'skill_reply'
  | 'skill_interest'
  | 'skill_accepted'
  | 'skill_declined'
  | 'skill_cancelled'
  | 'skill_kudos_request'
  | 'event_new'
  | 'event_changed'
  | 'event_cancelled';

export type AppNotification = {
  notification_id: number;
  type: NotificationType;
  title: string;
  message: string;
  sent_at: string;
  is_read: boolean;
  /** null if the notification isn't about a post, or the post was deleted. */
  post_id: number | null;
  /** null when the linked post no longer exists. */
  post_kind: SkillKind | null;
  engagement_id: number | null;
  /** The club it's about (events, announcements); null otherwise or if the club was deleted. */
  club_id: number | null;
  club_name: string | null;
  /** null for a cancelled event, or once the event is deleted. */
  event_id: number | null;
  /** null once the announcement is deleted (club_id still opens the club's list). */
  announcement_id: number | null;
  actor: Pick<SkillAuthor, 'user_id' | 'username' | 'first_name' | 'last_name'> | null;
};

export const notificationsApi = {
  list: (token: string, options: { limit?: number; offset?: number; unread?: boolean } = {}) => {
    const params = [
      options.limit !== undefined && `limit=${options.limit}`,
      options.offset !== undefined && `offset=${options.offset}`,
      options.unread && 'unread=true',
    ].filter(Boolean);
    return apiRequest<{
      notifications: AppNotification[];
      unread_count: number;
      limit: number;
      offset: number;
      has_more: boolean;
    }>(`/notifications${params.length ? `?${params.join('&')}` : ''}`, { token });
  },

  markRead: (token: string, notificationId: number) =>
    apiRequest<{ notification_id: number; unread_count: number }>(`/notifications/${notificationId}/read`, {
      method: 'POST',
      token,
    }),

  markAllRead: (token: string) =>
    apiRequest<{ updated: number; unread_count: number }>('/notifications/read-all', { method: 'POST', token }),
};

// ---------- Skill Exchange agreements ("engagements") ----------

/** Someone's response to a post ("I can help" / "I'd like this") and, once accepted, the agreement. */
export type SkillEngagement = {
  engagement_id: number;
  post_id: number;
  status: EngagementStatus;
  starts_at: string;
  ends_at: string;
  location: string | null;
  /** From the person who responded. */
  message: string | null;
  /** The poster's note when accepting or declining. */
  response_message: string | null;
  cancel_message: string | null;
  cancelled_by: number | null;
  /** Offers: when the poster marked it complete and asked for Kudos. */
  kudos_requested_at: string | null;
  /** Kudos was given for this agreement (at most once). */
  kudos_given: boolean;
  created_at: string;
  updated_at: string;
  /** The person who responded. */
  user: SkillAuthor;
  post: {
    post_id: number;
    kind: SkillKind;
    title: string;
    status: SkillStatus;
    location: string | null;
    location_flexible: boolean;
    author: SkillAuthor;
  };
  /** The viewer wrote the post. */
  is_poster: boolean;
  /** The viewer is the person who responded. */
  is_requester: boolean;
};

export const ENGAGEMENT_MESSAGE_MAX = 300;

type EngagementResponse = { message: string; engagement: SkillEngagement };

export const engagementsApi = {
  /** Not on your own post; the time must sit inside one of the post's dates (and, for offers, not overlap a booked time). */
  interest: (token: string, postId: number, input: { starts_at: string; ends_at: string; location?: string | null; message?: string | null }) =>
    apiRequest<EngagementResponse>(`/skill-exchange/posts/${postId}/interest`, { method: 'POST', body: input, token }),

  /** The poster gets every response; anyone else only their own. */
  forPost: (token: string, postId: number) =>
    apiRequest<{ engagements: SkillEngagement[] }>(`/skill-exchange/posts/${postId}/engagements`, { token }),

  get: (token: string, engagementId: number) =>
    apiRequest<{ engagement: SkillEngagement }>(`/skill-exchange/engagements/${engagementId}`, { token }),

  accept: (token: string, engagementId: number, message?: string | null) =>
    apiRequest<EngagementResponse>(`/skill-exchange/engagements/${engagementId}/accept`, { method: 'POST', body: { message: message || null }, token }),

  /** The other person is only told if there's a message. */
  decline: (token: string, engagementId: number, message?: string | null) =>
    apiRequest<EngagementResponse>(`/skill-exchange/engagements/${engagementId}/decline`, { method: 'POST', body: { message: message || null }, token }),

  /** Accepted: either person cancels (the other is told). Pending: the sender withdraws it. */
  cancel: (token: string, engagementId: number, message?: string | null) =>
    apiRequest<EngagementResponse>(`/skill-exchange/engagements/${engagementId}/cancel`, { method: 'POST', body: { message: message || null }, token }),

  /** Poster, accepted only. Requests: the request becomes complete (awardKudos thanks the helper). Offers: asks the other person for Kudos. */
  complete: (token: string, engagementId: number, awardKudos?: boolean) =>
    apiRequest<EngagementResponse>(`/skill-exchange/engagements/${engagementId}/complete`, {
      method: 'POST',
      body: awardKudos === undefined ? {} : { award_kudos: awardKudos },
      token,
    }),

  /** Completed only, once. Requests: the poster gives it. Offers: the person who was helped gives it. */
  kudos: (token: string, engagementId: number) =>
    apiRequest<EngagementResponse>(`/skill-exchange/engagements/${engagementId}/kudos`, { method: 'POST', body: {}, token }),
};

/** The signed-in user's Skill Exchange numbers (Profile). */
export type SkillSummary = {
  post_count: number;
  request_count: number;
  offer_count: number;
  /** Kudos received: requests and offers fulfilled. */
  kudos: number;
  /** Newest 3 of their posts. */
  recent: Pick<SkillPost, 'post_id' | 'kind' | 'title' | 'status' | 'created_at'>[];
};

// ---------- Direct messages (/direct-messages) ----------

// thin wrappers: screen calls directMessagesApi.send(...) -> apiRequest(...) does the real fetch
// (adds the token header + 15s timeout, throws ApiError on any failure).
// URLs live here so if the backend changes (like the conversations rewrite later) only this part changes.

// one msg, exactly what Anson's controller sends back. ids are real numbers b/c it casts them ::int.
// TS types only exist while coding, gone when the app runs. just lets tsc catch typos like m.mesage_id.
export type DirectMessage = {
  message_id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  sent_at: string; // ISO timestamp. JSON has no date type, so Postgres timestamps show up as strings.
};

// same cap the backend checks (MAX_LENGTH in directMessagesController.js).
// app only uses it for the counter + maxLength. server's what actually enforces it, never trust the client.
export const DM_MAX_LENGTH = 2000;

export const directMessagesApi = {
  // server pulls the sender from the token, so we only say who it's going to.
  // also means nobody can fake being someone else, sender_id never comes from the body.
  // <DirectMessage> = "response looks like a DirectMessage" -> sent.message_id etc. autocomplete.
  send: (token: string, receiverId: number, content: string) =>
    apiRequest<DirectMessage>('/direct-messages', {
      method: 'POST', // POST = create something new.
      body: { receiver_id: receiverId, content }, // app's camelCase -> API's snake_case, renamed here.
      token, // shorthand for token: token. apiRequest turns it into "Authorization: Bearer <token>".
    }),

  // whole back-and-forth between me + userId, oldest first (no paging yet).
  // GET is the default. response = { messages: [...] }, an object wrapping the array.
  conversation: (token: string, userId: number) =>
    apiRequest<{ messages: DirectMessage[] }>(`/direct-messages/${userId}`, { token }),

  // everyone I've messaged (either direction) w/ the newest msg between us, newest first.
  list: (token: string) => apiRequest<{ conversations: DmConversation[] }>('/direct-messages', { token }),
};

// one row of the Chats list: the other person + the latest msg between us.
export type DmConversation = {
  user_id: number;
  username: string;
  first_name: string;
  last_name: string;
  profile_image: string | null;
  last_message: string;
  last_sent_at: string;
  last_from_me: boolean;
};

// ---------- Club announcements (/clubs/:id/announcements) ----------
// Anson's routes (sql/015). Reading is public; posting/editing/deleting needs officer, president, or admin.

export type ApiAnnouncement = {
  announcement_id: number;
  user_id: number;
  club_id: number;
  title: string; // <= 200 chars
  content: string; // <= 5000 chars
  sent_at: string; // ISO
  // the poster's name: only on the list (create/update don't join users)
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
};

export type AnnouncementInput = { title: string; content: string };

export const announcementsApi = {
  /** the club's announcements, newest first (bare array, like GET /clubs) */
  listForClub: (clubId: number) => apiRequest<ApiAnnouncement[]>(`/clubs/${clubId}/announcements`),
  create: (clubId: number, input: AnnouncementInput, token: string) =>
    apiRequest<ApiAnnouncement>(`/clubs/${clubId}/announcements`, { method: 'POST', body: input, token }),
  /** PUT needs both title and content (the API replaces both) */
  update: (clubId: number, announcementId: number, input: AnnouncementInput, token: string) =>
    apiRequest<ApiAnnouncement>(`/clubs/${clubId}/announcements/${announcementId}`, {
      method: 'PUT',
      body: input,
      token,
    }),
  remove: (clubId: number, announcementId: number, token: string) =>
    apiRequest<{ message: string; announcement_id: number }>(
      `/clubs/${clubId}/announcements/${announcementId}`,
      { method: 'DELETE', token },
    ),
};
