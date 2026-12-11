import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AppIcon } from '@/components/app-icon';
import { EmptyState, EventCard, createCardStyles } from '@/components/club-cards';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';
import { clubsApi } from '@/lib/api'; 
import { useClub } from '@/lib/clubs';
import { useEvents } from '@/lib/events';
import { useThemedStyles } from '@/state/theme';

/** Club detail: about, join/leave, and the club's upcoming events. */
export default function ClubScreen() {
  const styles = useThemedStyles(createStyles);
  const cardStyles = useThemedStyles(createCardStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { club, loading, error } = useClub(Number(id));
  const { isJoined, toggleJoin, refreshMemberships } = useAppState();
  // this club's upcoming events; called up here because hooks can't come after the early returns below
  const clubEvents = useEvents({ club_id: Number(id) });
  const { user,session } = useAuth();
  //admins only see delete botton
  const isAdmin = user?.role === 'admin';

  if (loading) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Loading…" />
      </View>
    );
  }

  if (!club) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Club not found" />
        <EmptyState
          title="We couldn't find that club"
          message="It may have been removed. Go back and try another one."
        />
      </View>
    );
  }

  const joined = isJoined(club.club_id);

  //admin needs to confirm before deleting a club
  function confirmDelete() {
    if (!club || !session) return;
    Alert.alert(
      'Delete club?',
      `"${club.name}" will be removed for everyone. This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await clubsApi.remove(club.club_id, session.access_token);
              await refreshMemberships(); //removes it from Your Clubs
              router.back();
            } catch {
              Alert.alert("Couldn't delete club", 'Please try again.');
            }
          },
        },
      ],
    );
  }

  const memberCount = club.member_count;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <ScreenHeader title={club.name} subtitle={`${club.category} · ${memberCount} members`} />

      <View style={styles.hero}>
        <AppIcon name={club.icon} size={68} />
        <View style={styles.tag}>
          <Text style={styles.tagText}>{club.category}</Text>
        </View>
      </View>

      <Pressable
        onPress={() => toggleJoin(club.club_id)}
        style={({ pressed }) => [
          styles.joinButton,
          joined && styles.joinButtonJoined,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: joined }}
        accessibilityLabel={joined ? `Leave ${club.name}` : `Join ${club.name}`}>
        <Text style={[styles.joinText, joined && styles.joinTextJoined]}>
          {joined ? '✓ Joined' : 'Join Club'}
        </Text>
      </Pressable>

      <Text style={cardStyles.sectionTitle} accessibilityRole="header">
        About
      </Text>
      <Text style={styles.body}>{club.description}</Text>

      <Text style={cardStyles.sectionTitle} accessibilityRole="header">
        Upcoming Events
      </Text>
      {clubEvents.loading ? (
        <Text style={styles.body}>Loading events…</Text>
      ) : clubEvents.error ? (
        <EmptyState icon="warning" title="Couldn't load events" message={clubEvents.error} />
      ) : clubEvents.events.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No upcoming events"
          message="Check back later for new events from this club."
        />
      ) : (
        // showClub off: every event here is hosted by this club
        clubEvents.events.map((event) => <EventCard key={event.event_id} event={event} showClub={false} />)
      )}
      {/*This makes it so only joined members have access to announcements, non members would only see About & Upcoming Events */}
      {joined && (
        <>
          <Text style={cardStyles.sectionTitle} accessibilityRole="header">Announcements</Text>

          <Pressable
            style={({ pressed }) => [
              styles.announcementButton,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              router.push({
                pathname: "/club-announcements",
                params: {
                  clubId: String(club.club_id),
                  name: club.name,
                },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Club Announcements: updates and info from ${club.name}`}
          >
            <View>
              <Text style={styles.announcementButtonTitle}>Club Announcements</Text>
              <Text style={styles.announcementButtonText}>View updates and info from the club</Text>
            </View>

            <Text style={styles.arrow}>›</Text>
          </Pressable>

          {/* the club's group chat; members only, like Announcements (the chat screen also checks with the server) */}
          <Pressable
            style={({ pressed }) => [styles.announcementButton, pressed && styles.pressed]}
            onPress={() =>
              router.push({
                pathname: '/club-chat',
                params: { clubId: String(club.club_id), name: club.name },
              })
            }
            accessibilityRole="button"
            accessibilityLabel={`Club Chat: talk with the members of ${club.name}`}>
            <View>
              <Text style={styles.announcementButtonTitle}>Club Chat</Text>
              <Text style={styles.announcementButtonText}>Talk with the other members of the club</Text>
            </View>

            <Text style={styles.arrow}>›</Text>
          </Pressable>
        </>
      )}

      {/*only admins see this */}
      {isAdmin && (
        <Pressable
          onPress={confirmDelete}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${club.name}`}>
          <Text style={styles.deleteText}>Delete Club</Text>
        </Pressable>
      )}

    </ScrollView>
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
  hero: {
    alignItems: 'center',
    marginTop: 24,
  },
  tag: {
    marginTop: 12,
    backgroundColor: colors.tagBackground,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  tagText: {
    color: colors.textAccentOnSurface,
    fontSize: 14,
  },
  joinButton: {
    marginHorizontal: 20,
    marginTop: 22,
    minHeight: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  joinButtonJoined: {
    backgroundColor: colors.surface,
  },
  joinText: {
    color: colors.onPrimary,
    fontSize: 17,
    fontWeight: 'bold',
  },
  joinTextJoined: {
    color: colors.textAccentOnSurface,
  },
  pressed: {
    opacity: 0.7,
  },
  body: {
    marginHorizontal: 20,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },

  announcementButton: {
    marginHorizontal: 20,
    marginTop: 10,
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderAnnouncements,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  announcementButtonTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: colors.text,
  },

  announcementButtonText: {
    fontSize: 14,
    color: colors.textMutedAnnouncements,
    marginTop: 5,
    maxWidth: 280,
  },

  arrow: {
    fontSize: 30,
    color: colors.textAccent,
  },

  deleteButton: {
    marginHorizontal: 20,
    marginTop: 30,
    minHeight: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.danger,
  },

  deleteText: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: 'bold',
  },
});
