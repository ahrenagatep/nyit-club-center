import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { AnnouncementPreview } from '@/components/announcement-preview';
import { AppIcon } from '@/components/app-icon';
import { EmptyState, createCardStyles } from '@/components/club-cards';
import { ClubEventCard } from '@/components/club-event-card';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { useAppState } from '@/state/app-state';
import { useCanManageClub } from '@/lib/club-role';
import { useClub } from '@/lib/clubs';
import { useEvents } from '@/lib/events';
import { useThemedStyles } from '@/state/theme';

import { useEffect, useState } from 'react';
import { ChatAvatar } from '@/components/chat-avatar';
import { clubsApi, type ClubMember } from '@/lib/api';
import { useAuth } from '@/state/auth';

/** Club detail: about, join/leave, and the club's upcoming events. */
export default function ClubScreen() {
  const styles = useThemedStyles(createStyles);
  const cardStyles = useThemedStyles(createCardStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { club, loading, error } = useClub(Number(id));
  const { isJoined, toggleJoin, refreshMemberships, myClubs, memberCount } = useAppState();
  // this club's upcoming events; called up here because hooks can't come after the early returns below
  const clubEvents = useEvents({ club_id: Number(id) });

  const { user, session } = useAuth();
  //admins only see delete botton
  const isAdmin = user?.role === 'admin';

  const [members, setMembers] = useState<ClubMember[]>([]);
  const [membersError, setMembersError] = useState('');
  const joinedNow = isJoined(Number(id)); // reload the list after joining or leaving
  const [showAllMembers, setShowAllMembers] = useState(false);

  const [transferTarget, setTransferTarget] = useState<number | null>(null); // member being asked "make president?"
  const [transferring, setTransferring] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [membersReload, setMembersReload] = useState(0); // bump to reload the list
  const myRole = myClubs.find((c) => c.club_id === Number(id))?.role;
  const canTransfer = myRole === 'president' || isAdmin;
  // officer/president of this club, or an admin: changes the empty-state hint (the server checks again)
  const canManageEvents = useCanManageClub(Number.isInteger(Number(id)) ? Number(id) : null);

  useEffect(() => {
    if (!session) return;
    clubsApi
      .listMembers(Number(id), session.access_token)
      .then((res) => {
        setMembers(res.members);
        setMembersError('');
      })
      .catch(() => setMembersError("Couldn't load members."));
  }, [id, session, joinedNow, membersReload]);

  async function transferTo(newPresidentId: number) {
    if (!session || transferring) return;
    setTransferring(true);
    setTransferError('');
    try {
      await clubsApi.transfer(Number(id), newPresidentId, session.access_token);
      setTransferTarget(null);
      await refreshMemberships(); // role becomes member
      setMembersReload((n) => n + 1); // reload list
    } catch (e) {
      setTransferError(e instanceof Error ? e.message : "Couldn't transfer presidency. Please try again.");
    } finally {
      setTransferring(false);
    }
  }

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

  const memberTotal = memberCount(club); // updates right after Join/Leave

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <ScreenHeader title={club.name} subtitle={`${club.category} · ${memberTotal} members`} />

      <View style={styles.hero}>
        <AppIcon name={club.icon} size={68} />
        <View style={styles.tag}>
          <Text style={styles.tagText}>{club.category}</Text>
        </View>
      </View>

      <View style={styles.joinRow}>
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

        {/* the club's group chat, members only (the chat screen also checks with the server).
            sits next to "Joined" so it shows up exactly when chat becomes available */}
        {joined && (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/club-chat',
                params: { clubId: String(club.club_id), name: club.name },
              })
            }
            style={({ pressed }) => [styles.chatButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Open ${club.name} group chat`}>
            <AppIcon name="chat" size={26} />
          </Pressable>
        )}
      </View>

      <Text style={cardStyles.sectionTitle} accessibilityRole="header">
        About
      </Text>
      <Text style={styles.body}>{club.description}</Text>

      {(members.length > 0 || membersError !== '') && (
        <Text style={cardStyles.sectionTitle} accessibilityRole="header">
          Members
        </Text>
      )}
      {membersError ? <Text style={styles.body}>{membersError}</Text> : null}
            {(showAllMembers ? members : members.slice(0, 5)).map((m) => {
        const name = [m.first_name, m.last_name].filter(Boolean).join(' ') || m.username;
        const confirming = transferTarget === m.user_id;
        return (
          <View key={m.user_id}>
            <View style={styles.memberRow}>
              <Pressable
                onPress={() => router.push({ pathname: '/user/[id]', params: { id: String(m.user_id) } })}
                style={({ pressed }) => [styles.memberMain, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ${m.role === 'president' ? 'president' : 'member'}. View profile`}>
                <ChatAvatar name={name} imageUrl={m.profile_image} size={40} />
                <View style={styles.memberText}>
                  <Text style={styles.memberName}>{name}</Text>
                  <Text style={styles.memberRole}>{m.role === 'president' ? 'President' : 'Member'}</Text>
                </View>
              </Pressable>
              {canTransfer && m.role !== 'president' && !confirming && (
                <Pressable
                  onPress={() => {
                    setTransferError('');
                    setTransferTarget(m.user_id);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Make ${name} the president`}>
                  <Text style={styles.transferLink}>Make president</Text>
                </Pressable>
              )}
            </View>
            {confirming && (
              <View style={styles.transferConfirm}>
                <Text style={styles.transferConfirmText}>
                  Make {name} the president? The current president becomes a regular member.
                </Text>
                {transferError ? <Text style={styles.transferError}>{transferError}</Text> : null}
                <View style={styles.transferButtons}>
                  <Pressable onPress={() => setTransferTarget(null)} disabled={transferring} accessibilityRole="button">
                    <Text style={styles.transferCancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable onPress={() => transferTo(m.user_id)} disabled={transferring} accessibilityRole="button">
                    <Text style={styles.transferConfirmButtonText}>{transferring ? 'Transferring…' : 'Transfer'}</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        );
      })}
      {members.length > 5 && (
        <Pressable
          onPress={() => setShowAllMembers((v) => !v)}
          style={({ pressed }) => [styles.membersToggle, pressed && styles.pressed]}
          accessibilityRole="button">
          <Text style={styles.membersToggleText}>
            {showAllMembers ? 'Show fewer' : `Show all ${members.length} members`}
          </Text>
        </Pressable>
      )}

      {/* newest announcements + "View all"; members only, like before. null = don't load for non-members */}
      <AnnouncementPreview clubId={joined ? club.club_id : null} clubName={club.name} />

      {/* "View all ›" opens the full list, which is also where managers add events (same as Announcements) */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionHeaderTitle} accessibilityRole="header">
          Upcoming Events
        </Text>
        <Pressable
          onPress={() => router.push({ pathname: '/club-events', params: { clubId: String(club.club_id), name: club.name } })}
          style={({ pressed }) => [styles.sectionLink, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`View all events for ${club.name}`}>
          <Text style={styles.sectionLinkText}>View all ›</Text>
        </Pressable>
      </View>
      {clubEvents.loading ? (
        <Text style={styles.body}>Loading events…</Text>
      ) : clubEvents.error ? (
        <EmptyState icon="warning" title="Couldn't load events" message={clubEvents.error} />
      ) : clubEvents.events.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="No upcoming events"
          message={canManageEvents ? 'Tap "View all" to add one.' : 'Check back later for new events from this club.'}
        />
      ) : (
        // same card style as the Announcements above; only the next few, the rest are under "View all"
        clubEvents.events
          .slice(0, EVENT_PREVIEW_COUNT)
          .map((event) => <ClubEventCard key={event.event_id} event={event} />)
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

// how many upcoming events the club page shows; the rest are under "View all"
const EVENT_PREVIEW_COUNT = 3;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  // "Upcoming Events" title with "View all ›" on the right, same as the Announcements header
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 26,
    marginBottom: 10,
  },
  sectionHeaderTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.text,
  },
  sectionLink: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingLeft: 8,
  },
  sectionLinkText: {
    color: colors.textAccent,
    fontSize: 17,
    fontWeight: '600',
  },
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
  // Join button + (members) the chat icon button, side by side
  joinRow: {
    flexDirection: 'row',
    gap: 10,
    marginHorizontal: 20,
    marginTop: 22,
  },
  joinButton: {
    flex: 1,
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
  // square, same height and outline as the "Joined" button next to it
  chatButton: {
    width: 52,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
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
    memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  memberText: { flex: 1 },
  memberName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  memberRole: { color: colors.textMuted, fontSize: 13 },
  membersToggle: { marginHorizontal: 20, paddingVertical: 12 },
  membersToggleText: { color: colors.textAccent, fontSize: 15, fontWeight: '600' },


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
  memberMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  transferLink: { color: colors.textAccent, fontSize: 14, fontWeight: '600' },
  transferConfirm: { marginHorizontal: 20, paddingVertical: 10, gap: 10 },
  transferConfirmText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  transferError: { color: colors.error, fontSize: 14 },
  transferButtons: { flexDirection: 'row', gap: 20 },
  transferCancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  transferConfirmButtonText: { color: colors.error, fontSize: 15, fontWeight: '700' },
});