/**
 * Event card for the club page's Upcoming Events, styled like the Announcements cards next to it:
 *   Title
 *   Short description (2 lines max)
 *   Fri, Dec 12 · 7:00 PM – 9:00 PM · Room 210 · 3 going      ("Today" / "Tomorrow" for the next two days)
 *   [RSVP]
 * Used on the club page, the club's events list, Home, and Explore. showClub adds the host club
 * to the front of the details line (Home and Explore mix clubs; a club's own pages don't need it).
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RsvpButton, openEvent } from '@/components/club-cards';
import type { ThemeColors } from '@/constants/theme';
import { formatEventDayRelative, formatEventTimeRange, type ClubEvent } from '@/lib/events';
import { useAppState } from '@/state/app-state';
import { useThemedStyles } from '@/state/theme';

export function ClubEventCard({ event, showClub = false }: { event: ClubEvent; showClub?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { hasRsvp, toggleRsvp, rsvpPending, attendeeCount } = useAppState();
  const day = formatEventDayRelative(event.event_date);
  const time = formatEventTimeRange(event);
  const going = attendeeCount(event); // updates right after this user RSVPs or cancels
  const meta = `${showClub ? `${event.club_name} · ` : ''}${day} · ${time} · ${event.location} · ${going} going`;

  // the card body and RSVP are siblings, so each is its own touch target (no <button> inside a <button> on web)
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => openEvent(event.event_id)}
        style={({ pressed }) => pressed && styles.pressed}
        accessibilityRole="button"
        accessibilityLabel={`${event.title}${showClub ? `, hosted by ${event.club_name}` : ''}. ${event.description ? `${event.description}. ` : ''}${day} at ${time}, ${event.location}, ${going} going`}
        accessibilityHint="Opens the event details">
        <Text style={styles.title} numberOfLines={1}>
          {event.title}
        </Text>
        {/* clipped to 2 lines; the full text is on the event page */}
        {event.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {event.description}
          </Text>
        ) : null}
        <Text style={styles.meta}>{meta}</Text>
      </Pressable>

      <RsvpButton
        going={hasRsvp(event.event_id)}
        pending={rsvpPending(event.event_id)}
        onPress={() => toggleRsvp(event.event_id)}
        title={event.title}
      />
    </View>
  );
}

// same outline card, type sizes and muted color as components/announcement-preview.tsx
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.borderAnnouncements,
    borderRadius: 14,
    padding: 16,
  },
  pressed: {
    opacity: 0.7,
  },
  title: {
    fontSize: 17,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 4,
  },
  description: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMutedAnnouncements,
    marginTop: 8,
  },
});
