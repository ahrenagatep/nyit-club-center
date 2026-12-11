/**
 * Create a club event (/club-event-form?clubId=3), or edit one (/club-event-form?clubId=3&eventId=12).
 * Officers, the president, and admins only; the server checks that, the app just shows its answer.
 * Its own screen (not a pop-up) so we never navigate while a web Modal is closing.
 * Dates and times are picked in campus (New York) time, whatever zone the phone is in.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { CategoryChip } from '@/components/club-cards';
import { FormField } from '@/components/form-field';
import { MonthCalendar } from '@/components/month-calendar';
import { ScreenHeader } from '@/components/screen-header';
import { Stepper } from '@/components/slot-picker';
import { ThemedSwitch } from '@/components/themed-switch';
import type { ThemeColors } from '@/constants/theme';
import { ApiError, clubsApi, eventsApi, type EventInput } from '@/lib/api';
import { parseId } from '@/lib/announcements';
import { EVENT_CATEGORIES, EVENT_LIMITS, eventError, isEventCategory, type EventCategory } from '@/lib/events';
import { addDays, campusDateKeyOf, campusMinutesOf, campusTimeToIso, formatDayKey, formatMinutes, todayKey } from '@/lib/skill-dates';
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';
import { useTheme, useThemedStyles } from '@/state/theme';

type Field = 'title' | 'date' | 'time' | 'location' | 'description';
type FieldErrors = Partial<Record<Field, string>>;

const DAY = 1440; // minutes in a day
const STEP = 15; // ‹ › move the time 15 minutes (Skill Exchange uses 30; events need quarter hours)
const MAX_END = 7 * DAY; // an end time can be up to a week after the start day (multi-day trips)
const DEFAULT_START = 18 * 60; // 6:00 PM
const DEFAULT_LENGTH = 2 * 60;
const COUNT_FROM = 0.8; // character counts show up once you're near the cap

// whole days between two "YYYY-MM-DD" keys (b - a)
function daysBetween(a: string, b: string): number {
  const toUtc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / (DAY * 60 * 1000));
}

// "9:00 PM", or "Sat, Dec 13 · 1:00 AM" when the end is on a later day than the start
function formatEnd(dayKey: string | null, end: number): string {
  const extraDays = Math.floor(end / DAY);
  const time = formatMinutes(end % DAY);
  if (!dayKey || extraDays === 0) return time;
  return `${formatDayKey(addDays(dayKey, extraDays))} · ${time}`;
}

function CharCount({ value, max, label }: { value: string; max: number; label: string }) {
  const styles = useThemedStyles(createStyles);
  const length = value.trim().length;
  if (length < max * COUNT_FROM) return null;
  return (
    <Text
      style={[styles.counter, length > max && styles.counterOver]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${label}: ${length} of ${max} characters`}>
      {length}/{max}
    </Text>
  );
}

// "2 h", "1 h 30 min", "30 min"
function formatLength(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export default function ClubEventFormScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { session } = useAuth();
  const { refreshRsvps } = useAppState();
  const params = useLocalSearchParams<{ clubId?: string; eventId?: string }>();
  const clubId = parseId(params.clubId);
  const editId = parseId(params.eventId);
  const badLink = clubId === null || (params.eventId !== undefined && editId === null);

  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<EventCategory | null>(null); // null = same as the club
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [start, setStart] = useState(DEFAULT_START);
  const [hasEnd, setHasEnd] = useState(true);
  const [end, setEnd] = useState(DEFAULT_START + DEFAULT_LENGTH); // minutes after the start day's midnight

  // edit mode: where the event started before, so an already-started event can keep its date
  const [originalStart, setOriginalStart] = useState<string | null>(null);
  const [clubName, setClubName] = useState('');
  const [clubCategory, setClubCategory] = useState<string | null>(null);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // load the club (name, category, and "does it exist"), plus the event when editing
  useEffect(() => {
    if (badLink || clubId === null) return;
    let cancelled = false;
    Promise.all([clubsApi.get(clubId), editId ? eventsApi.get(editId) : Promise.resolve(null)])
      .then(([club, found]) => {
        if (cancelled) return;
        setClubName(club.name);
        setClubCategory(club.category);
        if (found) {
          const event = found.event;
          if (event.club_id !== clubId) {
            setLoadError('This event belongs to a different club. Go back and try again.');
            return;
          }
          const day = campusDateKeyOf(event.event_date);
          const startMin = campusMinutesOf(event.event_date);
          setTitle(event.title);
          setLocation(event.location ?? '');
          setDescription(event.description ?? '');
          // the API fills in the club's category when the event has none, so "same as club" covers both
          setCategory(event.category !== club.category && isEventCategory(event.category) ? event.category : null);
          setDayKey(day);
          setStart(startMin);
          setOriginalStart(event.event_date);
          if (event.ends_at) {
            // wall-clock minutes from the start day's midnight, so it lines up with the end stepper
            setEnd(daysBetween(day, campusDateKeyOf(event.ends_at)) * DAY + campusMinutesOf(event.ends_at));
            setHasEnd(true);
          } else {
            setEnd(startMin + DEFAULT_LENGTH);
            setHasEnd(false);
          }
        }
        setLoaded(true);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) {
          // clubs 404 says "Club not found", events 404 says "Event not found"
          setLoadError(
            /club/i.test(error.message)
              ? "We couldn't find that club."
              : "We couldn't find that event. It may have been deleted.",
          );
        } else {
          setLoadError(eventError(error, editId ? 'edit this event' : 'create an event'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [badLink, clubId, editId]);

  const today = todayKey();
  const originalDay = originalStart ? campusDateKeyOf(originalStart) : null;
  // past days can't be picked, except the day an already-started event is on (so editing it still works)
  const firstKey = originalDay && originalDay < today ? originalDay : today;
  const lastKey = addDays(today, 2 * 365);

  const startIso = dayKey ? campusTimeToIso(dayKey, start) : null;
  const endIso = dayKey && hasEnd ? campusTimeToIso(dayKey, end) : null;
  // the pickers work in whole minutes, but the API can hold seconds (e.g. 6:47:23 PM): compare by the minute,
  // and send the original value back untouched when the start wasn't moved
  const originalMinuteIso = originalStart ? campusTimeToIso(campusDateKeyOf(originalStart), campusMinutesOf(originalStart)) : null;
  const keptOldStart = originalStart !== null && startIso === originalMinuteIso;

  // "Mon, Dec 21 · 7:00 PM – 9:00 PM (2 h)"; before a day is picked, a nudge to pick one
  const summary = dayKey
    ? `${formatDayKey(dayKey)} · ${formatMinutes(start)}${hasEnd ? ` – ${formatEnd(dayKey, end)} (${formatLength(end - start)})` : ''}`
    : 'Tap the day of the event.';

  // moving the start keeps the event's length, so the end follows along
  const changeStart = (next: number) => {
    const length = end - start;
    setStart(next);
    setEnd(Math.min(MAX_END, next + length));
    setErrors((e) => ({ ...e, time: undefined }));
  };

  // same rules the server uses (required title, length caps, end after start), plus no past starts (D5)
  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const t = title.trim();
    if (!t) next.title = 'Add a title.';
    else if (t.length > EVENT_LIMITS.title) next.title = `Keep the title to ${EVENT_LIMITS.title} characters.`;
    if (location.trim().length > EVENT_LIMITS.location) next.location = `Keep the location to ${EVENT_LIMITS.location} characters.`;
    if (description.trim().length > EVENT_LIMITS.description) {
      next.description = `Keep the description to ${EVENT_LIMITS.description} characters.`;
    }
    if (!dayKey || !startIso) {
      next.date = 'Pick a date.';
    } else {
      // an event that already started may keep its start time; a new or moved start must be in the future
      if (!keptOldStart && new Date(startIso).getTime() <= Date.now()) {
        next.time = "That start time has already passed. Pick a later one.";
      } else if (endIso && new Date(endIso).getTime() <= new Date(startIso).getTime()) {
        next.time = 'The end time has to be after the start time.';
      }
    }
    return next;
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else if (clubId !== null) router.replace({ pathname: '/club/[id]', params: { id: String(clubId) } });
    else router.replace('/home');
  };

  const submit = async () => {
    if (!session || saving || clubId === null) return;
    const found = validate();
    setErrors(found);
    setFormError(Object.keys(found).length ? 'Fix the highlighted fields first.' : null);
    if (Object.keys(found).length || !startIso) return;

    setSaving(true);
    try {
      const input: EventInput = {
        title: title.trim(),
        event_date: keptOldStart && originalStart ? originalStart : startIso,
        ends_at: endIso,
        location: location.trim() || null,
        description: description.trim() || null,
        category,
      };
      if (editId) {
        await eventsApi.update(clubId, editId, input, session.access_token);
        refreshRsvps(); // Profile's "my events" list shows the new time/place too
        goBack(); // the event page reloads when it comes back into focus
      } else {
        const { event } = await eventsApi.create(clubId, input, session.access_token);
        // the new event takes the form's place, so Back returns to the club page (same as Skill Exchange posts)
        router.replace({ pathname: '/event/[id]', params: { id: String(event.event_id) } });
      }
    } catch (error) {
      // the typed text stays put; only the message changes
      setFormError(eventError(error, editId ? 'save changes' : 'create this event'));
      setSaving(false);
    }
  };

  const heading = editId ? 'Edit event' : 'New event';

  // bad link, or still loading / failed to load
  if (badLink || loadError || !loaded) {
    const message = badLink ? "This link isn't valid. Go back and try again." : loadError;
    return (
      <View style={styles.container}>
        <ScreenHeader title={heading} />
        <View style={styles.center}>
          {message ? (
            <Text style={styles.formError} accessibilityRole="alert">
              {message}
            </Text>
          ) : (
            <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading event" />
          )}
        </View>
      </View>
    );
  }

  const clearError = (field: Field) => setErrors((e) => ({ ...e, [field]: undefined }));

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenHeader title={heading} subtitle={clubName} />

        <View style={styles.form}>
          {/* same order and look as the Skill Exchange post form: title, description, date + time, location, category.
              no maxLength: pasting too much shows a red count + message instead of cutting text off silently */}
          <FormField
            label="Title (required)"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              clearError('title');
            }}
            placeholder="e.g. General Meeting"
            error={errors.title}
          />
          <CharCount value={title} max={EVENT_LIMITS.title} label="Title" />

          <FormField
            label="Description (optional)"
            value={description}
            onChangeText={(t) => {
              setDescription(t);
              clearError('description');
            }}
            placeholder="What's happening, who it's for, what to bring"
            multiline
            textAlignVertical="top"
            style={styles.multiline}
            error={errors.description}
          />
          <CharCount value={description} max={EVENT_LIMITS.description} label="Description" />

          <Text style={styles.label}>Date and time (required)</Text>
          <Text style={styles.note}>Times are New York (campus) time.</Text>
          <MonthCalendar
            firstKey={firstKey}
            lastKey={lastKey}
            initialKey={dayKey ?? today}
            isSelectable={(key) => key >= today || key === originalDay}
            selected={new Set(dayKey ? [dayKey] : [])}
            onPress={(key) => {
              setDayKey(key);
              clearError('date');
              clearError('time');
            }}
            invalid={!!errors.date}
          />

          {/* the Skill Exchange time controls: ‹ time › steppers and a switch row */}
          <Stepper
            label="Start time"
            value={formatMinutes(start)}
            canDecrease={start - STEP >= 0}
            canIncrease={start + STEP < DAY}
            onDecrease={() => changeStart(start - STEP)}
            onIncrease={() => changeStart(start + STEP)}
          />
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel} nativeID="event-end-label">
              Add an end time
            </Text>
            <ThemedSwitch
              value={hasEnd}
              onValueChange={(on) => {
                setHasEnd(on);
                if (on && end <= start) setEnd(Math.min(MAX_END, start + DEFAULT_LENGTH));
                clearError('time');
              }}
              accessibilityLabel="Add an end time"
              accessibilityLabelledBy="event-end-label"
            />
          </View>
          {hasEnd && (
            <Stepper
              label="End time"
              value={formatEnd(dayKey, end)}
              canDecrease={end - STEP > start}
              canIncrease={end + STEP <= MAX_END}
              onDecrease={() => {
                setEnd(end - STEP);
                clearError('time');
              }}
              onIncrease={() => {
                setEnd(end + STEP);
                clearError('time');
              }}
            />
          )}

          {/* one line that sums up the pick, like the Skill Exchange date summary */}
          <Text style={styles.summary} accessibilityLiveRegion="polite">
            {summary}
          </Text>
          <Text style={styles.fieldError} accessibilityLiveRegion="polite">
            {errors.date ?? errors.time ?? ''}
          </Text>

          <FormField
            label="Location (optional)"
            value={location}
            onChangeText={(t) => {
              setLocation(t);
              clearError('location');
            }}
            placeholder="e.g. Anna Rubin Hall, Room 303, or Zoom"
            error={errors.location}
          />
          <CharCount value={location} max={EVENT_LIMITS.location} label="Location" />

          <Text style={styles.label}>Category</Text>
          <Text style={styles.note}>Leave it on "Same as club" unless this event fits another category better.</Text>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Category">
            <CategoryChip
              label={clubCategory ? `Same as club (${clubCategory})` : 'Same as club'}
              active={category === null}
              onPress={() => setCategory(null)}
            />
            {EVENT_CATEGORIES.map((c) => (
              <CategoryChip key={c} label={c} active={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>

          <Text style={styles.formError} accessibilityLiveRegion="polite" accessibilityRole={formError ? 'alert' : undefined}>
            {formError ?? ''}
          </Text>

          <Pressable
            onPress={submit}
            disabled={saving}
            style={({ pressed }) => [styles.submit, saving && styles.submitBusy, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            accessibilityLabel={editId ? 'Save changes' : 'Create event'}>
            <Text style={styles.submitText}>
              {saving ? (editId ? 'Saving…' : 'Creating…') : editId ? 'Save changes' : 'Create event'}
            </Text>
          </Pressable>

          <Pressable
            onPress={goBack}
            style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Cancel">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// same values as the Skill Exchange post form (skill-exchange/new.tsx) and its slot picker
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pressed: {
    opacity: 0.7,
  },
  form: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textLabel,
    marginBottom: 8,
  },
  note: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: -4,
    marginBottom: 10,
  },
  multiline: {
    flex: 1,
    minHeight: 110,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  switchLabel: {
    fontSize: 15,
    color: colors.text,
  },
  summary: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 8,
  },
  fieldError: {
    color: colors.error,
    fontSize: 13,
    minHeight: 18,
    marginTop: 4,
    marginBottom: 10,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  // sits in the space FormField leaves for its error line
  counter: {
    alignSelf: 'flex-end',
    fontSize: 12,
    color: colors.textMuted,
    marginTop: -22,
    marginBottom: 10,
  },
  counterOver: {
    color: colors.error,
    fontWeight: '700',
  },
  formError: {
    color: colors.error,
    fontSize: 14,
    minHeight: 20,
    marginTop: 6,
    marginBottom: 8,
    textAlign: 'center',
  },
  submit: {
    backgroundColor: colors.primary,
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBusy: {
    opacity: 0.7,
  },
  submitText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  cancel: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  cancelText: {
    color: colors.textAccent,
    fontSize: 15,
    fontWeight: '600',
  },
});
