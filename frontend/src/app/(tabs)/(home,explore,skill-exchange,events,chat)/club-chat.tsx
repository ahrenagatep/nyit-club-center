// Club chat: a club's group chat. open it like /club-chat?clubId=3&name=Robotics%20Club
// (from the Chats tab's Group Chats list, or the Club Chat button on a club's page).
// works like dm-chat.tsx: load the whole chat, then check for new msgs every few secs while it's open (no sockets yet).
//
// who can see it: only the club's members (or an admin). the server answers 403 for anyone else,
// so this screen shows "you're not in this club" and never shows them any messages.
//
// how it connects: this screen -> clubMessagesApi (lib/api.ts) -> GET/POST /clubs/:id/messages
//   -> routes/clubs.js -> clubsController.js (listClubMessages / sendClubMessage) -> club_messages table

import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { ChatAvatar } from '@/components/chat-avatar';
import { EmptyState } from '@/components/club-cards';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { ApiError, CLUB_MESSAGE_MAX_LENGTH, clubMessagesApi, type ClubMessage } from '@/lib/api';
import { clubSenderName, formatMessageTime } from '@/lib/chat';
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';
import { useTheme, useThemedStyles } from '@/state/theme';

const POLL_MS = 5000; // how often we check for new msgs while the chat's open (same as DMs)

// what the screen is showing: still loading, the chat, or one of the "can't open it" messages
type Status = 'loading' | 'ready' | 'notMember' | 'notFound';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Your session has expired. Sign out and log in again.';
    return error.message; // the server's own msg, e.g. "content must be 2000 characters or less"
  }
  return 'Something went wrong. Please try again.';
}

// adds new msgs instead of replacing the list, so a slow poll can't make a just-sent msg blink out
// (same idea as dm-chat.tsx). same array back when nothing's new = no redraw.
function mergeMessages(current: ClubMessage[], incoming: ClubMessage[]): ClubMessage[] {
  const seen = new Set(current.map((m) => m.message_id));
  const fresh = incoming.filter((m) => !seen.has(m.message_id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort((a, b) => a.message_id - b.message_id);
}

function openProfile(userId: number) {
  // the profile screen sends you to your own Profile page if it's you
  router.push({ pathname: '/user/[id]', params: { id: String(userId) } });
}

export default function ClubChatScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { session, user } = useAuth();
  const { myClubs } = useAppState();

  const { clubId, name } = useLocalSearchParams<{ clubId?: string; name?: string }>();
  const id = /^\d+$/.test(clubId ?? '') ? Number(clubId) : null; // only digits count as a club id
  // the name from the link, else from the user's clubs, else a plain title
  const clubName = name?.trim() || myClubs.find((c) => c.club_id === id)?.name || 'Club Chat';

  const [messages, setMessages] = useState<ClubMessage[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const listRef = useRef<FlatList<ClubMessage>>(null);
  const inFlight = useRef(false); // no overlapping requests if one is slow
  const statusRef = useRef(status); // the timer reads this to stop asking once the answer is "not a member" / "no club"
  statusRef.current = status;

  // the server is what decides who can read the chat: 403 = not in the club, 404 = no such club.
  // either way the messages are cleared, so nothing is left on screen for someone who can't see it.
  const handleRefusal = (e: unknown): boolean => {
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
      setMessages([]);
      setStatus(e.status === 403 ? 'notMember' : 'notFound');
      return true;
    }
    return false;
  };

  const load = useCallback(async () => {
    if (!session || id === null || inFlight.current) return;
    inFlight.current = true;
    try {
      const { messages: latest } = await clubMessagesApi.list(session.access_token, id);
      setMessages((current) => mergeMessages(current, latest));
      setStatus('ready');
      setLoadError(null);
    } catch (e) {
      if (!handleRefusal(e)) {
        setLoadError(errorMessage(e)); // old msgs stay on screen, just add the error line
        setStatus((s) => (s === 'loading' ? 'ready' : s));
      }
    } finally {
      inFlight.current = false;
    }
  }, [session, id]);

  // load right away when the screen comes into view, then every few secs; stop when it's left.
  // (coming back after joining the club loads it again, so the chat opens then.)
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(() => {
        if (statusRef.current === 'ready' || statusRef.current === 'loading') load();
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  const send = async () => {
    const text = draft.trim();
    if (!session || id === null || !text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const sent = await clubMessagesApi.send(session.access_token, id, text);
      // the server sends back the saved msg without the sender's details; they're the signed-in user's
      const mine: ClubMessage = {
        ...sent,
        username: user?.username ?? null,
        first_name: user?.first_name ?? null,
        last_name: user?.last_name ?? null,
        profile_image: user?.profile_image ?? null,
      };
      setMessages((current) => mergeMessages(current, [mine]));
      setDraft('');
    } catch (e) {
      if (!handleRefusal(e)) setSendError(errorMessage(e)); // text stays in the box to try again
    } finally {
      setSending(false);
    }
  };

  // web only: Enter sends, Shift+Enter = new line (phones just add a line)
  const onKeyPress = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const event = e.nativeEvent as TextInputKeyPressEventData & { shiftKey?: boolean };
    if (Platform.OS === 'web' && event.key === 'Enter' && !event.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const canSend = draft.trim().length > 0 && !sending;
  const charsLeft = CLUB_MESSAGE_MAX_LENGTH - draft.length;

  // ----- can't open this chat (hooks above always run first; these returns come after them) -----

  if (id === null) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Club Chat" />
        <EmptyState icon="warning" title="Couldn't open this chat" message="This link doesn't point to a club. Go back and open the chat from the club's page or the Chats tab." />
      </View>
    );
  }

  if (status === 'notFound') {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Club Chat" />
        <EmptyState icon="warning" title="We couldn't find that club" message="It may have been removed. Go back and try another one." />
      </View>
    );
  }

  if (status === 'notMember') {
    return (
      <View style={styles.container}>
        <ScreenHeader title={clubName} subtitle="Club Chat" />
        <EmptyState
          icon="lock"
          title="You're not in this club"
          message="Only members can see and send messages in this club's chat. Join the club to take part."
        />
        <Pressable
          onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(id) } })}
          style={({ pressed }) => [styles.clubButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`View ${clubName}`}>
          <Text style={styles.clubButtonText}>View club</Text>
        </Pressable>
      </View>
    );
  }

  // ----- the chat -----

  // one msg: photo + name (both open the sender's profile), time, then the text
  const renderMessage = ({ item }: { item: ClubMessage }) => {
    const sender = clubSenderName(item);
    const time = formatMessageTime(item.sent_at);
    const known = item.username !== null; // null = the sender's account was deleted, no profile to open
    return (
      <View style={styles.message}>
        <Pressable
          onPress={() => openProfile(item.sender_id)}
          disabled={!known}
          style={({ pressed }) => pressed && styles.pressed}
          accessibilityRole="button"
          accessibilityLabel={`View ${sender}'s profile`}>
          <ChatAvatar name={sender} imageUrl={item.profile_image} size={40} />
        </Pressable>
        <View style={styles.messageBody}>
          <View style={styles.messageTop}>
            <Pressable
              onPress={() => openProfile(item.sender_id)}
              disabled={!known}
              style={({ pressed }) => [styles.senderButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`View ${sender}'s profile`}>
              <Text style={styles.sender} numberOfLines={1}>
                {sender}
              </Text>
            </Pressable>
            <Text style={styles.time}>{time}</Text>
          </View>
          <Text style={styles.content} selectable accessibilityLabel={`${sender}, ${time}: ${item.content}`}>
            {item.content}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={clubName} subtitle="Club Chat" />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {status === 'loading' ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading messages" />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => String(m.message_id)}
            renderItem={renderMessage}
            contentContainerStyle={messages.length === 0 ? styles.emptyList : styles.listContent}
            // new msgs (or the first load) -> jump to the newest one at the bottom
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <Text style={styles.emptyText}>No messages yet. Be the first to say something to the club!</Text>
            }
          />
        )}

        {loadError ? (
          <Text style={styles.errorText} accessibilityRole="alert">
            {loadError}
          </Text>
        ) : null}

        <View style={styles.composer}>
          {sendError ? (
            <Text style={styles.sendErrorText} accessibilityRole="alert">
              Not sent: {sendError}
            </Text>
          ) : null}
          {charsLeft <= 200 ? <Text style={styles.counter}>{charsLeft} characters left</Text> : null}

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              onKeyPress={onKeyPress}
              placeholder={`Message ${clubName}`}
              placeholderTextColor={colors.placeholderOnSurface}
              multiline
              maxLength={CLUB_MESSAGE_MAX_LENGTH}
              editable={status === 'ready'}
              accessibilityLabel={`Message ${clubName}`}
            />
            <Pressable
              onPress={send}
              disabled={!canSend}
              style={({ pressed }) => [styles.sendButton, !canSend && styles.sendDisabled, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Send"
              accessibilityState={{ disabled: !canSend, busy: sending }}>
              {sending ? (
                <ActivityIndicator color={colors.onPrimaryOnSurface} />
              ) : (
                <Text style={styles.sendText}>Send</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// same color jobs as the DM screen (dm-chat.tsx), so both chats look alike in every theme
const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    center: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    emptyList: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: 24,
    },
    emptyText: {
      color: colors.textMutedChat,
      fontSize: 15,
      textAlign: 'center',
    },
    message: {
      flexDirection: 'row',
      paddingVertical: 8,
      gap: 12,
    },
    messageBody: {
      flex: 1,
    },
    messageTop: {
      flexDirection: 'row',
      alignItems: 'baseline',
    },
    senderButton: {
      flexShrink: 1,
    },
    sender: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    time: {
      color: colors.textMutedChatTime,
      fontSize: 12,
      marginLeft: 8,
    },
    content: {
      color: colors.textSecondary,
      fontSize: 15,
      lineHeight: 21,
      marginTop: 2,
    },
    composer: {
      borderTopWidth: 1,
      borderTopColor: colors.borderChat,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      paddingTop: 8,
      paddingBottom: 12,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
    },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.borderStrongOnSurface,
      backgroundColor: colors.inputBackground,
      color: colors.textOnSurface,
      fontSize: 15,
      paddingHorizontal: 12,
      paddingTop: 11,
      paddingBottom: 11,
    },
    sendButton: {
      minWidth: 64,
      minHeight: 44,
      borderRadius: 12,
      backgroundColor: colors.primaryOnSurface,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
    },
    sendDisabled: {
      opacity: 0.45,
    },
    sendText: {
      color: colors.onPrimaryOnSurface,
      fontSize: 15,
      fontWeight: '700',
    },
    // the counter and send error sit in the message bar (`surface`), so they use the *OnSurface jobs
    counter: {
      color: colors.textMutedOnSurface,
      fontSize: 12,
      textAlign: 'right',
      marginBottom: 4,
    },
    errorText: {
      color: colors.error,
      fontSize: 14,
      paddingHorizontal: 16,
      paddingVertical: 6,
      textAlign: 'center',
    },
    sendErrorText: {
      color: colors.errorOnSurface,
      fontSize: 14,
      paddingHorizontal: 16,
      paddingVertical: 6,
      textAlign: 'center',
    },
    // "View club" on the not-a-member screen
    clubButton: {
      alignSelf: 'center',
      minHeight: 48,
      paddingHorizontal: 28,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    clubButtonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '700',
    },
    pressed: {
      opacity: 0.7,
    },
  });
