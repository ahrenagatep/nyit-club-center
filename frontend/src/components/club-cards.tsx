/**
 * Reusable club and event cards shared by Home, Explore, My Clubs, and the
 * Club/Event detail screens. Each card is a single pressable that opens the detail
 * screen; RSVP is a separate sibling button so it doesn't trigger navigation.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { AppIcon, IconText, type IconName } from '@/components/app-icon';
import type { ThemeColors } from '@/constants/theme';
import { getMemberCount, type Club } from '@/data/mock-data';
import { formatEventDate, formatEventTimeRange, type ClubEvent } from '@/lib/events';
import { useAppState } from '@/state/app-state';
import { OnSurface, useThemedStyles } from '@/state/theme';

export function openClub(clubId: number) {
  router.push({ pathname: '/club/[id]', params: { id: String(clubId) } });
}

export function openEvent(eventId: number) {
  router.push({ pathname: '/event/[id]', params: { id: String(eventId) } });
}

/** Full-width club row: picture, name, subtitle, chevron. */
export function ClubRow({ club, subtitle }: { club: Club; subtitle?: string }) {
  const styles = useThemedStyles(createStyles);
  const { isJoined } = useAppState();
  const line =
    subtitle ?? `${getMemberCount(club, isJoined(club.club_id))} members · ${club.category}`;

  return (
    <Pressable
      onPress={() => openClub(club.club_id)}
      style={({ pressed }) => [styles.clubRow, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${club.name}, ${line}`}
      accessibilityHint="Opens the club page">
      <AppIcon name={club.icon} size={36} />
      <View style={styles.rowText}>
        <Text style={styles.clubName}>{club.name}</Text>
        <Text style={styles.muted}>{line}</Text>
      </View>
      <Text style={styles.chevron} importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}

/** Event card with date badge, details, and an RSVP toggle. */
export function EventCard({ event, showClub = true }: { event: ClubEvent; showClub?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { hasRsvp, toggleRsvp, rsvpPending, attendeeCount } = useAppState();
  const going = hasRsvp(event.event_id);
  const date = formatEventDate(event.event_date);
  const time = formatEventTimeRange(event);

  // The card body and the RSVP button are siblings (not nested) so each is its
  // own touch target and the web build doesn't render a <button> inside a <button>.
  return (
    <View style={styles.eventCard}>
      <Pressable
        onPress={() => openEvent(event.event_id)}
        style={({ pressed }) => pressed && styles.pressed}
        accessibilityRole="button"
        accessibilityLabel={`${event.title}${showClub ? `, hosted by ${event.club_name}` : ''}, ${date} at ${time}, ${event.location}`}
        accessibilityHint="Opens the event details">
        <View style={styles.eventTopRow}>
          <View style={styles.eventTextArea}>
            <Text style={styles.eventTitle}>{event.title}</Text>
            {showClub ? <Text style={styles.eventClub}>{event.club_name}</Text> : null}
          </View>

          <View style={styles.dateBadge}>
            <Text style={styles.dateText}>{date}</Text>
          </View>
        </View>

        <View style={styles.eventDetails}>
          <IconText icon="clock" textStyle={styles.detailText}>{time}</IconText>
          <IconText icon="pin" textStyle={styles.detailText}>{event.location}</IconText>
          {/* the server's count, updated right after this user RSVPs or cancels */}
          <IconText icon="people" textStyle={styles.detailText}>{attendeeCount(event)}</IconText>
        </View>
      </Pressable>

      {/* on the card here; the Event screen shows the same button on the page */}
      <OnSurface>
        <RsvpButton
          going={going}
          pending={rsvpPending(event.event_id)}
          onPress={() => toggleRsvp(event.event_id)}
          title={event.title}
        />
      </OnSurface>
    </View>
  );
}

export function RsvpButton({
  going,
  pending = false,
  onPress,
  title,
}: {
  going: boolean;
  /** true while the RSVP request is in flight: dimmed and not pressable */
  pending?: boolean;
  onPress: () => void;
  title: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={pending} // blocks a double tap from sending a second request
      style={({ pressed }) => [
        styles.rsvpButton,
        going && styles.rsvpButtonGoing,
        (pressed || pending) && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: going, disabled: pending, busy: pending }}
      accessibilityLabel={going ? `Cancel RSVP for ${title}` : `RSVP to ${title}`}>
      <Text style={[styles.rsvpText, going && styles.rsvpTextGoing]}>
        {going ? '✓ Going' : 'RSVP'}
      </Text>
    </Pressable>
  );
}

/** Pill-shaped toggle chip (categories on Home/Explore, sort options, event filters). */
export function CategoryChip({
  label,
  active,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  /** Screen-reader label; defaults to the visible label. */
  accessibilityLabel?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? label}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  message,
}: {
  /** picture above the title; leave out for none */
  icon?: IconName;
  title: string;
  message: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.empty}>
      {icon ? <AppIcon name={icon} size={44} style={styles.emptyIcon} /> : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
    </View>
  );
}

/** Shared with the Club and Event screens: `const cardStyles = useThemedStyles(createCardStyles);` */
export const createCardStyles = (colors: ThemeColors) => StyleSheet.create({
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
    marginHorizontal: 20,
    marginTop: 26,
    marginBottom: 14,
  },
});

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  pressed: {
    opacity: 0.7,
  },
  clubRow: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  rowText: {
    marginLeft: 14,
    flex: 1,
  },
  clubName: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textOnSurface,
  },
  muted: {
    fontSize: 15,
    color: colors.textMutedOnSurface,
    marginTop: 6,
  },
  chevron: {
    fontSize: 28,
    color: colors.textMutedOnSurface,
    marginLeft: 8,
  },
  eventCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 20,
    backgroundColor: colors.surface,
  },
  eventTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  eventTextArea: {
    flex: 1,
    paddingRight: 12,
  },
  eventTitle: {
    color: colors.textOnSurface,
    fontSize: 19,
    fontWeight: '600',
  },
  eventClub: {
    color: colors.textMutedOnSurface,
    fontSize: 15,
    marginTop: 6,
  },
  dateBadge: {
    backgroundColor: colors.primaryTint,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 18,
  },
  dateText: {
    color: colors.textAccentOnSurface,
    fontSize: 15,
    fontWeight: '500',
  },
  eventDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 20,
  },
  detailText: {
    color: colors.textMutedOnSurface,
    fontSize: 14,
  },
  rsvpButton: {
    backgroundColor: colors.primary,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 13,
    alignItems: 'center',
    marginTop: 20,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  rsvpButtonGoing: {
    backgroundColor: colors.surface,
  },
  rsvpText: {
    color: colors.onPrimary,
    fontSize: 17,
    fontWeight: 'bold',
  },
  rsvpTextGoing: {
    color: colors.textAccentOnSurface, // the "Going" button is filled with `surface`, so it's a surface everywhere
  },
  chip: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 20,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 16,
  },
  chipActive: {
    backgroundColor: colors.primaryOnSurface,
  },
  chipText: {
    color: colors.textChip,
    fontSize: 16,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.onPrimaryOnSurface,
  },
  empty: {
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  emptyIcon: {
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 6,
  },
});
