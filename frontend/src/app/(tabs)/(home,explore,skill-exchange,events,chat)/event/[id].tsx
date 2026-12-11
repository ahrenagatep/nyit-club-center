import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AppIcon, type IconName } from '@/components/app-icon';
import { ClubRow, EmptyState, RsvpButton, createCardStyles } from '@/components/club-cards';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { eventsApi } from '@/lib/api';
import { useCanManageClub } from '@/lib/club-role';
import { useClub } from '@/lib/clubs';
import { eventError, formatEventDateLong, formatEventTimeRange, isPast, useEvent } from '@/lib/events';
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';
import { useThemedStyles } from '@/state/theme';

/** Event detail: when/where, RSVP, a link to the host club, and Edit/Delete for the club's managers. */
export default function EventScreen() {
  const styles = useThemedStyles(createStyles);
  const cardStyles = useThemedStyles(createCardStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { event, loading, error, notFound } = useEvent(Number(id));
  const { hasRsvp, toggleRsvp, rsvpPending, attendeeCount, refreshRsvps } = useAppState();
  const { session } = useAuth();
  // hooks run before the early returns below, so this takes null until the event loads
  const canManage = useCanManageClub(event?.club_id ?? null);
  // inline delete confirm (Alert.alert with buttons doesn't work on web)
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // "&& !event": when the screen refocuses, keep showing the loaded event while it refreshes
  if (loading && !event) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Loading…" />
      </View>
    );
  }

  if (error && !event) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Event" />
        <EmptyState icon="warning" title="Couldn't load this event" message={error} />
      </View>
    );
  }

  if (notFound || !event) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Event not found" />
        <EmptyState
          title="We couldn't find that event"
          message="It may have been cancelled. Go back and try another one."
        />
      </View>
    );
  }

  const going = hasRsvp(event.event_id);
  const rsvpCount = attendeeCount(event);

  const openForm = () =>
    router.push({
      pathname: '/club-event-form',
      params: { clubId: String(event.club_id), eventId: String(event.event_id) },
    });

  const deleteEvent = async () => {
    if (!session || deleting) return;
    setDeleting(true);
    setActionError(null);
    try {
      await eventsApi.remove(event.club_id, event.event_id, session.access_token);
      refreshRsvps(); // its RSVPs are gone too, so drop it from "my events"
      // back to where we came from; a cold link has nowhere to go back to, so open the club
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/club/[id]', params: { id: String(event.club_id) } });
    } catch (e) {
      setActionError(eventError(e, 'delete this event'));
      setDeleting(false);
    }
  };

  const ended = isPast(event); // the API refuses RSVPs once an event ends (409), so hide the button

  const details: { icon: IconName; label: string; value: string | null }[] = [
    { icon: 'calendar', label: 'Date', value: formatEventDateLong(event.event_date) },
    { icon: 'clock', label: 'Time', value: formatEventTimeRange(event) },
    { icon: 'pin', label: 'Location', value: event.location },
    { icon: 'people', label: 'Going', value: `${rsvpCount} students` }, // includes this user's latest RSVP
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <ScreenHeader title={event.title} subtitle={event.club_name} />

      <View style={styles.detailCard}>
        {details.map((item) => (
          <View
            key={item.label}
            style={styles.detailRow}
            accessible
            accessibilityLabel={`${item.label}: ${item.value}`}>
            <AppIcon name={item.icon} size={24} style={styles.detailIcon} />
            <View>
              <Text style={styles.detailLabel}>{item.label}</Text>
              <Text style={styles.detailValue}>{item.value}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.rsvpWrap}>
        {ended ? (
          <View style={styles.endedNote} accessible accessibilityLabel="This event has ended">
            <Text style={styles.endedText}>This event has ended</Text>
          </View>
        ) : (
          <RsvpButton
            going={going}
            pending={rsvpPending(event.event_id)}
            onPress={() => toggleRsvp(event.event_id)}
            title={event.title}
          />
        )}
      </View>

      {canManage && !confirming && (
        <View style={styles.tools}>
          <Pressable
            onPress={openForm}
            style={({ pressed }) => [styles.toolButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Edit event: ${event.title}`}>
            <Text style={styles.toolText}>Edit</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setActionError(null);
              setConfirming(true);
            }}
            style={({ pressed }) => [styles.toolButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Delete event: ${event.title}`}>
            <Text style={[styles.toolText, styles.toolDanger]}>Delete</Text>
          </Pressable>
        </View>
      )}

      {canManage && confirming && (
        <View style={styles.confirm} accessibilityLiveRegion="polite">
          <Text style={styles.confirmText}>
            Delete this event? This can't be undone.
            {/* the RSVP rows are deleted with the event (ON DELETE CASCADE) */}
            {rsvpCount > 0 &&
              ` ${rsvpCount} ${rsvpCount === 1 ? 'student' : 'students'} RSVP'd. Their RSVPs will be removed.`}
          </Text>
          <View style={styles.confirmButtons}>
            <Pressable
              onPress={() => setConfirming(false)}
              disabled={deleting}
              style={({ pressed }) => [styles.outlineButton, styles.confirmButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Keep event">
              <Text style={styles.outlineButtonText}>Keep</Text>
            </Pressable>
            <Pressable
              onPress={deleteEvent}
              disabled={deleting}
              style={({ pressed }) => [styles.dangerButton, styles.confirmButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityState={{ busy: deleting }}
              accessibilityLabel="Yes, delete event">
              <Text style={styles.dangerButtonText}>{deleting ? 'Deleting…' : 'Delete'}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {actionError && (
        <Text style={styles.errorText} accessibilityRole="alert">
          {actionError}
        </Text>
      )}

      <Text style={cardStyles.sectionTitle} accessibilityRole="header">
        About this event
      </Text>
      <Text style={styles.body}>{event.description || 'No description yet.'}</Text>

      <HostClub clubId={event.club_id} />
    </ScrollView>
  );
}

// the host club's row, loaded from GET /clubs/:id once the event is known
function HostClub({ clubId }: { clubId: number }) {
  const cardStyles = useThemedStyles(createCardStyles);
  const { club } = useClub(clubId);
  if (!club) return null;
  return (
    <>
      <Text style={cardStyles.sectionTitle} accessibilityRole="header">
        Hosted by
      </Text>
      <ClubRow club={club} />
    </>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: 35,
  },
  detailCard: {
    marginHorizontal: 20,
    marginTop: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  detailIcon: {
    marginRight: 12,
  },
  detailLabel: {
    fontSize: 13,
    color: colors.textMuted,
  },
  detailValue: {
    fontSize: 16,
    color: colors.text,
    fontWeight: '500',
    marginTop: 2,
  },
  rsvpWrap: {
    marginHorizontal: 20,
  },
  endedNote: {
    marginTop: 20,
    minHeight: 48,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  endedText: {
    color: colors.textMutedOnSurface,
    fontSize: 17,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
  // Edit / Delete row (managers only); same look as the announcements screen
  tools: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginHorizontal: 20,
    marginTop: 14,
  },
  toolButton: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textAccent,
  },
  // `danger` is too dim as text in Dark; this one passes AA
  toolDanger: {
    color: colors.dangerAnnouncements,
  },
  confirm: {
    backgroundColor: colors.dangerBackground,
    borderRadius: 12,
    padding: 14,
    marginHorizontal: 20,
    marginTop: 14,
  },
  confirmText: {
    fontSize: 15,
    color: colors.textOnSurface, // the pink box is light in every theme
    marginBottom: 12,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmButton: {
    flex: 1,
  },
  outlineButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  outlineButtonText: {
    color: colors.textAccent,
    fontSize: 15,
    fontWeight: '600',
  },
  dangerButton: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    color: colors.onDanger,
    fontSize: 15,
    fontWeight: '700',
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
    textAlign: 'center',
    marginHorizontal: 20,
    marginTop: 8,
  },
  body: {
    marginHorizontal: 20,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
});
