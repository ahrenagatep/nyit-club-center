/**
 * All of one club's upcoming events (the club page only previews the next few).
 * Opened from "View all events ›" on the club page: /club-events?clubId=3&name=Chess%20Club
 * Same layout as club-announcements.tsx; managers get "+ New event" on top.
 */
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AppIcon } from '@/components/app-icon';
import { ClubEventCard } from '@/components/club-event-card';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { parseId } from '@/lib/announcements';
import { useCanManageClub } from '@/lib/club-role';
import { useEvents } from '@/lib/events';
import { useTheme, useThemedStyles } from '@/state/theme';

export default function ClubEventsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ clubId: string; name?: string }>();
  // null when the link's clubId is missing or not a number; we never send those to the API
  const clubId = parseId(params.clubId);
  const clubName = typeof params.name === 'string' && params.name ? params.name : null;

  // -1 never matches a club, so a bad link loads nothing useful (and the bad-link message shows instead)
  const { events, loading, error, reload } = useEvents({ club_id: clubId ?? -1 });
  const canManage = useCanManageClub(clubId);

  // the big centered message used for empty / error / bad-link states
  const centerMessage = (title: string, text: string, icon: 'calendar' | 'warning', retry?: boolean) => (
    <View style={styles.emptyContainer}>
      <AppIcon name={icon} size={26} style={styles.emptyIcon} />
      <Text style={styles.emptyTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.emptyText}>{text}</Text>
      {retry && (
        <Pressable
          onPress={reload}
          style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Try again">
          <Text style={styles.outlineButtonText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );

  let body: React.ReactNode;
  if (clubId === null) {
    body = centerMessage("We couldn't find that club", "This link isn't valid. Go back and open the club again.", 'warning');
  } else if (loading && events.length === 0) {
    body = (
      <View style={styles.emptyContainer}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading events" />
      </View>
    );
  } else if (error && events.length === 0) {
    body = centerMessage("Couldn't load events", error, 'warning', true);
  } else if (events.length === 0) {
    body = centerMessage(
      'No upcoming events',
      canManage ? 'Add the first one so members know what is coming up.' : 'Check back later for new events from this club.',
      'calendar',
    );
  } else {
    // soonest first, same card as the club page
    body = events.map((event) => <ClubEventCard key={event.event_id} event={event} />);
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Events" subtitle={clubName ?? 'Upcoming events'} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {canManage && clubId !== null && (
          <Pressable
            onPress={() => router.push({ pathname: '/club-event-form', params: { clubId: String(clubId) } })}
            style={({ pressed }) => [styles.postButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={clubName ? `New event for ${clubName}` : 'New event'}>
            <Text style={styles.postButtonText}>+ New event</Text>
          </Pressable>
        )}

        {/* a failed reload keeps the old list on screen, with a note on top */}
        {error && events.length > 0 && (
          <Text style={styles.errorText} accessibilityRole="alert">
            {error}
          </Text>
        )}

        {body}
      </ScrollView>
    </View>
  );
}

// the cards bring their own 20px side margins, so the page only pads top and bottom
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingVertical: 20,
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: 100,
      paddingHorizontal: 45,
    },
    emptyIcon: {
      marginBottom: 16,
    },
    emptyTitle: {
      fontSize: 22,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 8,
      textAlign: 'center',
    },
    emptyText: {
      fontSize: 16,
      color: colors.textMutedAnnouncements,
      textAlign: 'center',
      lineHeight: 23,
    },
    pressed: {
      opacity: 0.7,
    },
    postButton: {
      backgroundColor: colors.primary,
      minHeight: 48,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: 20,
      marginBottom: 16,
    },
    postButtonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '700',
    },
    outlineButton: {
      minHeight: 46,
      minWidth: 140,
      marginTop: 18,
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
    errorText: {
      color: colors.error,
      fontSize: 14,
      textAlign: 'center',
      marginHorizontal: 20,
      marginBottom: 12,
    },
  });
