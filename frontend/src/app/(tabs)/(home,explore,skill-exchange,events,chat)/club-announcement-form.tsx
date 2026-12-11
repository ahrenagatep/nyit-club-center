/**
 * Post a club announcement (/club-announcement-form?clubId=3), or edit one
 * (/club-announcement-form?clubId=3&announcementId=7). Officers, the president, and admins only;
 * the server checks that, the app just shows its answer.
 * Its own screen (not a pop-up) so we never navigate while a web Modal is closing.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { FormField } from '@/components/form-field';
import { ScreenHeader } from '@/components/screen-header';
import type { ThemeColors } from '@/constants/theme';
import { ApiError, announcementsApi } from '@/lib/api';
import { ANNOUNCEMENT_LIMITS, announcementError, parseId } from '@/lib/announcements';
import { useAuth } from '@/state/auth';
import { useTheme, useThemedStyles } from '@/state/theme';

type FieldErrors = Partial<Record<'title' | 'content', string>>;

// counts only show up once you're close to the cap (80%), so short posts stay clean
const COUNT_FROM = 0.8;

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

export default function ClubAnnouncementFormScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ clubId?: string; announcementId?: string }>();
  const clubId = parseId(params.clubId);
  const editId = parseId(params.announcementId);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // edit mode: wait for the old text before showing the form
  const [loaded, setLoaded] = useState(!editId);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!editId || clubId === null) return;
    let cancelled = false;
    // there's no "get one announcement" route, so grab the club's list and pick ours out
    announcementsApi
      .listForClub(clubId)
      .then((rows) => {
        if (cancelled) return;
        const found = rows.find((a) => a.announcement_id === editId);
        if (!found) {
          setLoadError("We couldn't find that announcement. It may have been deleted.");
          return;
        }
        setTitle(found.title);
        setContent(found.content);
        setLoaded(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(
          error instanceof ApiError && error.status === 404
            ? "We couldn't find that club."
            : announcementError(error, 'edit this announcement'),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [clubId, editId]);

  // same rules the server uses (trimmed, required, length caps); profanity is left to the server
  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const t = title.trim();
    const c = content.trim();
    if (!t) next.title = 'Add a title.';
    else if (t.length > ANNOUNCEMENT_LIMITS.title) next.title = `Keep the title to ${ANNOUNCEMENT_LIMITS.title} characters.`;
    if (!c) next.content = 'Add the announcement text.';
    else if (c.length > ANNOUNCEMENT_LIMITS.content) next.content = `Keep the text to ${ANNOUNCEMENT_LIMITS.content} characters.`;
    return next;
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else if (clubId !== null) router.replace({ pathname: '/club-announcements', params: { clubId: String(clubId) } });
    else router.replace('/home');
  };

  const submit = async () => {
    if (!session || saving || clubId === null) return;
    const found = validate();
    setErrors(found);
    setFormError(Object.keys(found).length ? 'Fix the highlighted fields first.' : null);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const input = { title: title.trim(), content: content.trim() };
      if (editId) await announcementsApi.update(clubId, editId, input, session.access_token);
      else await announcementsApi.create(clubId, input, session.access_token);
      // the list reloads when it comes back into focus, so the new/edited post shows right away
      goBack();
    } catch (error) {
      // the typed text stays put; only the message changes
      setFormError(announcementError(error, editId ? 'save changes' : 'post'));
      setSaving(false);
    }
  };

  const heading = editId ? 'Edit announcement' : 'New announcement';

  // bad link, or still loading / failed to load the post being edited
  if (clubId === null || (params.announcementId && !editId) || loadError || !loaded) {
    const message =
      clubId === null || (params.announcementId && !editId) ? "This link isn't valid. Go back and try again." : loadError;
    return (
      <View style={styles.container}>
        <ScreenHeader title={heading} />
        <View style={styles.center}>
          {message ? (
            <Text style={styles.formError} accessibilityRole="alert">
              {message}
            </Text>
          ) : (
            <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading announcement" />
          )}
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenHeader title={heading} subtitle="Everyone who opens the club can read it" />

        <View style={styles.form}>
          {/* no maxLength: pasting too much shows a red count + message instead of cutting text off silently */}
          <FormField
            label="Title (required)"
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              setErrors((e) => ({ ...e, title: undefined }));
            }}
            placeholder="e.g. Meeting moved to Thursday"
            error={errors.title}
          />
          <CharCount value={title} max={ANNOUNCEMENT_LIMITS.title} label="Title" />

          <FormField
            label="Announcement (required)"
            value={content}
            onChangeText={(t) => {
              setContent(t);
              setErrors((e) => ({ ...e, content: undefined }));
            }}
            placeholder="What do members need to know?"
            multiline
            textAlignVertical="top"
            style={styles.multiline}
            error={errors.content}
          />
          <CharCount value={content} max={ANNOUNCEMENT_LIMITS.content} label="Announcement" />

          <Text style={styles.formError} accessibilityLiveRegion="polite" accessibilityRole={formError ? 'alert' : undefined}>
            {formError ?? ''}
          </Text>

          <Pressable
            onPress={submit}
            disabled={saving}
            style={({ pressed }) => [styles.submit, saving && styles.submitBusy, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            accessibilityLabel={editId ? 'Save changes' : 'Post announcement'}>
            <Text style={styles.submitText}>
              {saving ? (editId ? 'Saving…' : 'Posting…') : editId ? 'Save changes' : 'Post announcement'}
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
  multiline: {
    flex: 1,
    minHeight: 160,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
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
