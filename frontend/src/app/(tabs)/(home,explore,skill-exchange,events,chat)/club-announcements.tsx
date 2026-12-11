// Club Announcements: a club's announcements, newest first. open it like /club-announcements?clubId=3&name=Robotics%20Club
// (from the Club Announcements button on a club's page).
//
// who can do what:
//   - anyone who opens it can read (the server's GET is public; the club page only shows the button to members)
//   - only the club's PRESIDENT sees "New announcement", Edit and Delete. the group decided officers aren't used
//     anymore and admins shouldn't post. NOTE: the server itself still allows officers / admins (routes/clubs.js),
//     so this is an app-only rule until the backend is changed.
//
// how it connects: this screen -> announcementsApi (lib/api.ts) -> GET/POST/PUT/DELETE /clubs/:id/announcements
//   -> routes/clubs.js -> clubsController.js -> announcements table

import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";

import { AppIcon } from "@/components/app-icon";
import { EmptyState } from "@/components/club-cards";
import { ScreenHeader } from "@/components/screen-header";
import type { ThemeColors } from "@/constants/theme";
import {
    ANNOUNCEMENT_CONTENT_MAX,
    ANNOUNCEMENT_TITLE_MAX,
    ApiError,
    announcementsApi,
    type Announcement,
    type SavedAnnouncement,
} from "@/lib/api";
import { clubSenderName } from "@/lib/chat";
import { useAppState } from "@/state/app-state";
import { useAuth } from "@/state/auth";
import { useTheme, useThemedStyles } from "@/state/theme";

type Status = "loading" | "ready" | "notFound";

// which form is open: none, the "new announcement" form at the top, or editing one card
type Editor = null | { mode: "new" } | { mode: "edit"; id: number };

function errorMessage(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.status === 401) return "Your session has expired. Sign out and log in again.";
        if (error.status === 403) return "Only the club's president can do this.";
        return error.message; // the server's own msg, e.g. "title must be 200 characters or less"
    }
    return "Something went wrong. Please try again.";
}

// "Dec 10, 2026 at 3:42 PM" in the phone's time zone
function formatAnnouncementDate(iso: string): string {
    const sent = new Date(iso);
    if (Number.isNaN(sent.getTime())) return "";
    const day = sent.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const time = sent.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return `${day} at ${time}`;
}

export default function ClubAnnouncementsScreen() {
    const styles = useThemedStyles(createStyles);
    const { colors } = useTheme();
    const { session, user } = useAuth();
    const { myClubs } = useAppState();

    //it gets club ID (and name) that was sent from the club page
    const { clubId, name } = useLocalSearchParams<{ clubId?: string; name?: string }>();
    const id = /^\d+$/.test(clubId ?? "") ? Number(clubId) : null; // only digits count as a club id
    const myClub = myClubs.find((c) => c.club_id === id);
    const clubName = name?.trim() || myClub?.name || "";
    // the posting tools are for this club's president only (see the note at the top)
    const isPresident = myClub?.role === "president";

    const [announcements, setAnnouncements] = useState<Announcement[]>([]);
    const [status, setStatus] = useState<Status>("loading");
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    // the form (shared by "new" and "edit"; only one is open at a time)
    const [editor, setEditor] = useState<Editor>(null);
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // delete: which card is asking "are you sure?", and any error on that card
    const [confirmingId, setConfirmingId] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (id === null) return;
        try {
            const rows = await announcementsApi.list(id);
            setAnnouncements(rows);
            setStatus("ready");
            setLoadError(null);
        } catch (e) {
            if (e instanceof ApiError && e.status === 404) {
                setAnnouncements([]);
                setStatus("notFound");
            } else {
                setLoadError(errorMessage(e)); // anything already on screen stays, just add the error line
                setStatus((s) => (s === "loading" ? "ready" : s));
            }
        }
    }, [id]);

    // load when the screen comes into view (and again when coming back to it)
    useFocusEffect(
        useCallback(() => {
            load();
        }, [load]),
    );

    const refresh = async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    };

    // ----- the form -----

    const openNew = () => {
        setEditor({ mode: "new" });
        setTitle("");
        setContent("");
        setFormError(null);
        setConfirmingId(null);
    };

    const openEdit = (a: Announcement) => {
        setEditor({ mode: "edit", id: a.announcement_id });
        setTitle(a.title);
        setContent(a.content);
        setFormError(null);
        setConfirmingId(null);
    };

    const closeForm = () => {
        setEditor(null);
        setFormError(null);
    };

    const save = async () => {
        if (!session || id === null || !editor || saving) return;
        const body = { title: title.trim(), content: content.trim() };
        if (!body.title || !body.content) {
            setFormError("Add a title and a message.");
            return;
        }
        setSaving(true);
        setFormError(null);
        try {
            if (editor.mode === "new") {
                const saved = await announcementsApi.create(session.access_token, id, body);
                // the server sends it back without the poster's name; that's the signed-in user
                const mine: Announcement = {
                    ...saved,
                    username: user?.username ?? null,
                    first_name: user?.first_name ?? null,
                    last_name: user?.last_name ?? null,
                };
                setAnnouncements((current) => [mine, ...current]); // newest first
            } else {
                const saved: SavedAnnouncement = await announcementsApi.update(
                    session.access_token,
                    id,
                    editor.id,
                    body,
                );
                // keep the poster's name we already have; only the text changes
                setAnnouncements((current) =>
                    current.map((a) =>
                        a.announcement_id === saved.announcement_id
                            ? { ...a, title: saved.title, content: saved.content }
                            : a,
                    ),
                );
            }
            setEditor(null);
        } catch (e) {
            setFormError(errorMessage(e)); // what they typed stays in the form to try again
            // it was removed somewhere else: refresh so the list matches the server
            if (e instanceof ApiError && e.status === 404) load();
        } finally {
            setSaving(false);
        }
    };

    // ----- delete -----

    const askDelete = (announcementId: number) => {
        setConfirmingId(announcementId);
        setDeleteError(null);
        setEditor(null);
    };

    const remove = async (announcementId: number) => {
        if (!session || id === null || deleting) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await announcementsApi.remove(session.access_token, id, announcementId);
            setAnnouncements((current) => current.filter((a) => a.announcement_id !== announcementId));
            setConfirmingId(null);
        } catch (e) {
            if (e instanceof ApiError && e.status === 404) {
                // already gone: just take it off the screen
                setAnnouncements((current) => current.filter((a) => a.announcement_id !== announcementId));
                setConfirmingId(null);
            } else {
                setDeleteError(errorMessage(e));
            }
        } finally {
            setDeleting(false);
        }
    };

    // ----- can't open (hooks above always run first; these returns come after them) -----

    if (id === null) {
        return (
            <View style={styles.container}>
                <ScreenHeader title="Announcements" />
                <EmptyState
                    icon="warning"
                    title="Couldn't open announcements"
                    message="This link doesn't point to a club. Go back and open Announcements from the club's page."
                />
            </View>
        );
    }

    if (status === "notFound") {
        return (
            <View style={styles.container}>
                <ScreenHeader title="Announcements" />
                <EmptyState
                    icon="warning"
                    title="We couldn't find that club"
                    message="It may have been removed. Go back and try another one."
                />
            </View>
        );
    }

    // the title + message form; used for a new announcement (top of the list) and for editing a card
    const renderForm = () => {
        const isNew = editor?.mode === "new";
        const canSave = title.trim().length > 0 && content.trim().length > 0 && !saving;
        const titleLeft = ANNOUNCEMENT_TITLE_MAX - title.length;
        const contentLeft = ANNOUNCEMENT_CONTENT_MAX - content.length;
        return (
            <View style={styles.formCard}>
                <Text style={styles.formHeading} accessibilityRole="header">
                    {isNew ? "New announcement" : "Edit announcement"}
                </Text>

                <Text style={styles.label}>Title</Text>
                <TextInput
                    style={styles.input}
                    value={title}
                    onChangeText={setTitle}
                    placeholder="e.g. Meeting moved to Room 204"
                    placeholderTextColor={colors.placeholderForm}
                    maxLength={ANNOUNCEMENT_TITLE_MAX}
                    accessibilityLabel="Title"
                />
                {titleLeft <= 40 ? <Text style={styles.counter}>{titleLeft} characters left</Text> : null}

                <Text style={[styles.label, styles.labelSpaced]}>Message</Text>
                <TextInput
                    style={[styles.input, styles.messageInput]}
                    value={content}
                    onChangeText={setContent}
                    placeholder="What do members need to know?"
                    placeholderTextColor={colors.placeholderForm}
                    multiline
                    textAlignVertical="top"
                    maxLength={ANNOUNCEMENT_CONTENT_MAX}
                    accessibilityLabel="Message"
                />
                {contentLeft <= 500 ? <Text style={styles.counter}>{contentLeft} characters left</Text> : null}

                {formError ? (
                    <Text style={styles.errorText} accessibilityRole="alert">
                        {formError}
                    </Text>
                ) : null}

                <View style={styles.buttonRow}>
                    <Pressable
                        onPress={closeForm}
                        disabled={saving}
                        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel">
                        <Text style={styles.secondaryText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                        onPress={save}
                        disabled={!canSave}
                        style={({ pressed }) => [
                            styles.primaryButton,
                            !canSave && styles.disabled,
                            pressed && styles.pressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={isNew ? "Post announcement" : "Save changes"}
                        accessibilityState={{ disabled: !canSave, busy: saving }}>
                        {saving ? (
                            <ActivityIndicator color={colors.onPrimary} />
                        ) : (
                            <Text style={styles.primaryText}>{isNew ? "Post" : "Save"}</Text>
                        )}
                    </Pressable>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>

            <ScreenHeader
                title="Announcements"
                subtitle={clubName || "Updates and Information"}
            />

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
                }
            >

                {/* president only: the button, or the form once it's open */}
                {isPresident && status === "ready" ? (
                    editor?.mode === "new" ? (
                        renderForm()
                    ) : (
                        <Pressable
                            onPress={openNew}
                            style={({ pressed }) => [styles.newButton, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel="New announcement">
                            <AppIcon name="megaphone" size={20} />
                            <Text style={styles.newButtonText}>New announcement</Text>
                        </Pressable>
                    )
                ) : null}

                {loadError ? (
                    <Text style={styles.errorText} accessibilityRole="alert">
                        {loadError}
                    </Text>
                ) : null}

                {status === "loading" ? (
                    <ActivityIndicator
                        size="large"
                        color={colors.primary}
                        style={styles.spinner}
                        accessibilityLabel="Loading announcements"
                    />
                ) : announcements.length === 0 && loadError ? null : announcements.length === 0 ? (

                    <View style={styles.emptyContainer}>
                        <AppIcon name="megaphone" size={26} style={styles.emptyIcon} />
                        <Text style={styles.emptyTitle}>No announcements yet</Text>
                        <Text style={styles.emptyText}>
                            {isPresident ? "Post one to let your members know what's going on." : "Check back later"}
                        </Text>
                    </View>
                ) : (

                    //creates a card for an announcement (or the edit form in its place)
                    announcements.map((announcement) => {
                        if (editor?.mode === "edit" && editor.id === announcement.announcement_id) {
                            return <View key={announcement.announcement_id}>{renderForm()}</View>;
                        }
                        const confirming = confirmingId === announcement.announcement_id;
                        return (
                            <View key={announcement.announcement_id} style={styles.announcementCard}>
                                <Text style={styles.announcementTitle} selectable>{announcement.title}</Text>
                                <Text style={styles.announcementDate}>
                                    {clubSenderName(announcement)} · {formatAnnouncementDate(announcement.sent_at)}
                                </Text>
                                <Text style={styles.announcementMessage} selectable>{announcement.content}</Text>

                                {isPresident && !confirming ? (
                                    <View style={styles.cardActions}>
                                        <Pressable
                                            onPress={() => openEdit(announcement)}
                                            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Edit "${announcement.title}"`}>
                                            <Text style={styles.editText}>Edit</Text>
                                        </Pressable>
                                        <Pressable
                                            onPress={() => askDelete(announcement.announcement_id)}
                                            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}
                                            accessibilityRole="button"
                                            accessibilityLabel={`Delete "${announcement.title}"`}>
                                            <Text style={styles.deleteText}>Delete</Text>
                                        </Pressable>
                                    </View>
                                ) : null}

                                {confirming ? (
                                    <View style={styles.confirm} accessibilityLiveRegion="polite">
                                        <Text style={styles.confirmText}>
                                            Delete this announcement? Members won't see it anymore, and this can't be undone.
                                        </Text>
                                        {deleteError ? (
                                            <Text style={styles.confirmError} accessibilityRole="alert">
                                                {deleteError}
                                            </Text>
                                        ) : null}
                                        <View style={styles.buttonRow}>
                                            <Pressable
                                                onPress={() => setConfirmingId(null)}
                                                disabled={deleting}
                                                style={({ pressed }) => [styles.secondaryButton, styles.keepButton, pressed && styles.pressed]}
                                                accessibilityRole="button"
                                                accessibilityLabel="Keep announcement">
                                                <Text style={[styles.secondaryText, styles.keepText]}>Keep</Text>
                                            </Pressable>
                                            <Pressable
                                                onPress={() => remove(announcement.announcement_id)}
                                                disabled={deleting}
                                                style={({ pressed }) => [styles.dangerButton, pressed && styles.pressed]}
                                                accessibilityRole="button"
                                                accessibilityLabel="Delete announcement"
                                                accessibilityState={{ busy: deleting }}>
                                                {deleting ? (
                                                    <ActivityIndicator color={colors.onDanger} />
                                                ) : (
                                                    <Text style={styles.dangerText}>Delete</Text>
                                                )}
                                            </Pressable>
                                        </View>
                                    </View>
                                ) : null}
                            </View>
                        );
                    })

                )}

            </ScrollView>

        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    content: {
        padding: 20,
        paddingBottom: 35,
    },

    spinner: {
        marginTop: 60,
    },

    emptyContainer: {
        alignItems: "center",
        justifyContent: "center",
        paddingTop: 100,
        paddingHorizontal: 25,
    },

    emptyIcon: {
        marginBottom: 16,
    },

    emptyTitle: {
        fontSize: 22,
        fontWeight: "bold",
        color: colors.text,
        marginBottom: 8,
    },

    emptyText: {
        fontSize: 16,
        color: colors.textMutedAnnouncements,
        textAlign: "center",
        lineHeight: 23,
    },

    // "New announcement" (president only)
    newButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.primaryBorder,
        backgroundColor: colors.primarySurface,
        marginBottom: 16,
    },

    newButtonText: {
        fontSize: 16,
        fontWeight: "700",
        // primarySurface is a card color in NYIT / Cosmo (yellow / lilac), so the card accent goes on it
        color: colors.textAccentOnSurface,
    },

    announcementCard: {
        borderWidth: 1,
        borderColor: colors.borderAnnouncements,
        borderRadius: 14,
        padding: 16,
        marginBottom: 14,
    },

    announcementTitle: {
        fontSize: 18,
        fontWeight: "bold",
        color: colors.text,
        marginBottom: 4,
    },

    // who posted it and when
    announcementDate: {
        fontSize: 13,
        color: colors.textMutedAnnouncements,
        marginBottom: 10,
    },

    announcementMessage: {
        fontSize: 15,
        lineHeight: 22,
        color: colors.text,
    },

    cardActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 4,
        marginTop: 8,
    },

    linkButton: {
        minHeight: 44,
        minWidth: 56,
        paddingHorizontal: 10,
        alignItems: "center",
        justifyContent: "center",
    },

    editText: {
        fontSize: 15,
        fontWeight: "600",
        color: colors.textAccent,
    },

    deleteText: {
        fontSize: 15,
        fontWeight: "600",
        color: colors.dangerAnnouncements,
    },

    // "are you sure?" box inside a card. dangerBackground is a light box in NYIT / Cosmo,
    // so everything in it uses the *OnSurface jobs (like the confirm box in skill-exchange/engagement/[id].tsx)
    confirm: {
        borderRadius: 12,
        padding: 14,
        marginTop: 12,
        backgroundColor: colors.dangerBackground,
    },

    confirmText: {
        fontSize: 15,
        lineHeight: 21,
        color: colors.textOnSurface,
        marginBottom: 12,
    },

    confirmError: {
        fontSize: 14,
        color: colors.errorOnSurface,
        marginBottom: 10,
    },

    // the new / edit form (sits on the page background like the cards)
    formCard: {
        borderWidth: 1,
        borderColor: colors.primaryBorder,
        borderRadius: 14,
        padding: 16,
        marginBottom: 16,
    },

    formHeading: {
        fontSize: 18,
        fontWeight: "bold",
        color: colors.text,
        marginBottom: 12,
    },

    label: {
        fontSize: 15,
        fontWeight: "600",
        color: colors.textLabel,
        marginBottom: 8,
    },

    labelSpaced: {
        marginTop: 14,
    },

    input: {
        borderWidth: 1,
        borderColor: colors.borderStrong,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        color: colors.text,
    },

    messageInput: {
        minHeight: 120,
        maxHeight: 260,
    },

    counter: {
        fontSize: 12,
        color: colors.textMutedAnnouncements,
        textAlign: "right",
        marginTop: 4,
    },

    errorText: {
        fontSize: 14,
        color: colors.error,
        textAlign: "center",
        marginVertical: 8,
    },

    buttonRow: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 10,
        marginTop: 14,
    },

    primaryButton: {
        minHeight: 44,
        minWidth: 88,
        paddingHorizontal: 18,
        borderRadius: 12,
        backgroundColor: colors.primary,
        alignItems: "center",
        justifyContent: "center",
    },

    primaryText: {
        fontSize: 16,
        fontWeight: "700",
        color: colors.onPrimary,
    },

    secondaryButton: {
        minHeight: 44,
        minWidth: 88,
        paddingHorizontal: 18,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        alignItems: "center",
        justifyContent: "center",
    },

    secondaryText: {
        fontSize: 16,
        fontWeight: "600",
        color: colors.text,
    },

    dangerButton: {
        minHeight: 44,
        minWidth: 88,
        paddingHorizontal: 18,
        borderRadius: 12,
        backgroundColor: colors.danger,
        alignItems: "center",
        justifyContent: "center",
    },

    // "Keep" inside the confirm box
    keepButton: {
        borderColor: colors.borderStrongOnSurface,
    },

    keepText: {
        color: colors.textOnSurface,
    },

    dangerText: {
        fontSize: 16,
        fontWeight: "700",
        color: colors.onDanger,
    },

    disabled: {
        opacity: 0.45,
    },

    pressed: {
        opacity: 0.7,
    },

});
