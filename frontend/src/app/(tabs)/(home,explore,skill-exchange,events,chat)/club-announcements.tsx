import React, { useState } from "react";
import {
    ActivityIndicator,
    View,
    Text,
    ScrollView,
    StyleSheet,
    Pressable,
} from "react-native";

import { router, useLocalSearchParams } from "expo-router";
import { AppIcon } from "@/components/app-icon";
import { ScreenHeader } from "@/components/screen-header";
import type { ThemeColors } from "@/constants/theme";
import { announcementsApi, type ApiAnnouncement } from "@/lib/api";
import {
    announcementError,
    formatAnnouncementDate,
    parseId,
    posterName,
    useAnnouncements,
    useCanManageAnnouncements,
} from "@/lib/announcements";
import { useAuth } from "@/state/auth";
import { useTheme, useThemedStyles } from "@/state/theme";

export default function ClubAnnouncementsScreen() {
    const styles = useThemedStyles(createStyles);
    const { colors } = useTheme();
    const { session } = useAuth();
    //it gets club ID (and name, for the header) that was sent from the club page
    const params = useLocalSearchParams<{ clubId: string; name?: string }>();
    // null when the link's clubId is missing or not a number; we never send those to the API
    const clubId = parseId(params.clubId);
    const clubName = typeof params.name === "string" && params.name ? params.name : null;

    const { announcements, loading, error, notFound, reload, removeLocal } = useAnnouncements(clubId);
    const canManage = useCanManageAnnouncements(clubId);

    // inline delete confirm: which card is asking "Delete?", and which one is mid-delete
    const [confirmingId, setConfirmingId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [actionError, setActionError] = useState<{ id: number; message: string } | null>(null);

    const openForm = (announcementId?: number) => {
        if (clubId === null) return;
        router.push({
            pathname: "/club-announcement-form",
            params: {
                clubId: String(clubId),
                ...(announcementId ? { announcementId: String(announcementId) } : {}),
            },
        });
    };

    const deleteAnnouncement = async (announcement: ApiAnnouncement) => {
        if (!session || clubId === null || deletingId !== null) return;
        setDeletingId(announcement.announcement_id);
        setActionError(null);
        try {
            await announcementsApi.remove(clubId, announcement.announcement_id, session.access_token);
            removeLocal(announcement.announcement_id);
            setConfirmingId(null);
        } catch (e) {
            setActionError({ id: announcement.announcement_id, message: announcementError(e, "delete this announcement") });
        } finally {
            setDeletingId(null);
        }
    };

    // the big centered message used for empty / error / bad-link states
    const centerMessage = (title: string, text: string, retry?: boolean) => (
        <View style={styles.emptyContainer}>
            <AppIcon name={retry || title.includes("find") ? "warning" : "megaphone"} size={26} style={styles.emptyIcon} />
            <Text style={styles.emptyTitle} accessibilityRole="header">{title}</Text>
            <Text style={styles.emptyText}>{text}</Text>
            {retry && (
                <Pressable
                    onPress={reload}
                    style={({ pressed }) => [styles.outlineButton, styles.retryButton, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Try again">
                    <Text style={styles.outlineButtonText}>Try again</Text>
                </Pressable>
            )}
        </View>
    );

    let body: React.ReactNode;
    if (clubId === null) {
        body = centerMessage("We couldn't find that club", "This link isn't valid. Go back and open the club again.");
    } else if (notFound) {
        body = centerMessage("We couldn't find that club", "It may have been removed. Go back and try another one.");
    } else if (loading && announcements.length === 0) {
        body = (
            <View style={styles.emptyContainer}>
                <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading announcements" />
            </View>
        );
    } else if (error && announcements.length === 0) {
        body = centerMessage("Couldn't load announcements", error, true);
    } else if (announcements.length === 0) {
        body = centerMessage(
            "No announcements yet",
            canManage ? "Post the first one to let members know what's going on." : "Check back later",
        );
    } else {
        //creates a card for each announcement (the API sends them newest first)
        body = announcements.map((announcement) => {
            const id = announcement.announcement_id;
            const poster = posterName(announcement);
            const date = formatAnnouncementDate(announcement.sent_at);
            const confirming = confirmingId === id;
            const deleting = deletingId === id;
            return (
                <View key={id} style={styles.announcementCard}>
                    {/* one stop for screen readers: title, text, who and when; the buttons below stay separate */}
                    <View accessible accessibilityLabel={`${announcement.title}. ${announcement.content}. Posted by ${poster}, ${date}`}>
                        <Text style={styles.announcementTitle}>{announcement.title}</Text>
                        <Text style={styles.announcementMessage}>{announcement.content}</Text>
                        <Text style={styles.announcementDate}>{poster} · {date}</Text>
                    </View>

                    {canManage && !confirming && (
                        <View style={styles.tools}>
                            <Pressable
                                onPress={() => openForm(id)}
                                style={({ pressed }) => [styles.toolButton, pressed && styles.pressed]}
                                accessibilityRole="button"
                                accessibilityLabel={`Edit announcement: ${announcement.title}`}>
                                <Text style={styles.toolText}>Edit</Text>
                            </Pressable>
                            <Pressable
                                onPress={() => {
                                    setActionError(null);
                                    setConfirmingId(id);
                                }}
                                style={({ pressed }) => [styles.toolButton, pressed && styles.pressed]}
                                accessibilityRole="button"
                                accessibilityLabel={`Delete announcement: ${announcement.title}`}>
                                <Text style={[styles.toolText, styles.toolDanger]}>Delete</Text>
                            </Pressable>
                        </View>
                    )}

                    {/* inline "are you sure?" (Alert.alert with buttons doesn't work on web) */}
                    {canManage && confirming && (
                        <View style={styles.confirm} accessibilityLiveRegion="polite">
                            <Text style={styles.confirmText}>Delete this announcement? This can't be undone.</Text>
                            <View style={styles.confirmButtons}>
                                <Pressable
                                    onPress={() => setConfirmingId(null)}
                                    disabled={deleting}
                                    style={({ pressed }) => [styles.outlineButton, styles.confirmButton, pressed && styles.pressed]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Keep announcement">
                                    <Text style={styles.outlineButtonText}>Keep</Text>
                                </Pressable>
                                <Pressable
                                    onPress={() => deleteAnnouncement(announcement)}
                                    disabled={deleting}
                                    style={({ pressed }) => [styles.dangerButton, styles.confirmButton, pressed && styles.pressed]}
                                    accessibilityRole="button"
                                    accessibilityState={{ busy: deleting }}
                                    accessibilityLabel="Yes, delete announcement">
                                    <Text style={styles.dangerButtonText}>{deleting ? "Deleting…" : "Delete"}</Text>
                                </Pressable>
                            </View>
                        </View>
                    )}

                    {actionError?.id === id && (
                        <Text style={styles.errorText} accessibilityRole="alert">{actionError.message}</Text>
                    )}
                </View>
            );
        });
    }

    // the post button only makes sense once we know the club exists
    const showPostButton = canManage && clubId !== null && !notFound && !(error && announcements.length === 0);

    return (
        <View style={styles.container}>

            <ScreenHeader
                title="Announcements"
                subtitle={clubName ?? "Updates and Information"}
            />

            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                {showPostButton && (
                    <Pressable
                        onPress={() => openForm()}
                        style={({ pressed }) => [styles.postButton, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel="New announcement">
                        <Text style={styles.postButtonText}>+ New announcement</Text>
                    </Pressable>
                )}

                {/* a failed reload keeps the old list on screen, with a note on top */}
                {error && announcements.length > 0 && (
                    <Text style={styles.errorText} accessibilityRole="alert">{error}</Text>
                )}

                {body}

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
        textAlign: "center",
    },

    emptyText: {
        fontSize: 16,
        color: colors.textMutedAnnouncements,
        textAlign: "center",
        lineHeight: 23,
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
        marginBottom: 6,
    },

    announcementMessage: {
        fontSize: 15,
        lineHeight: 22,
        color: colors.text,
    },

    announcementDate: {
        fontSize: 13,
        color: colors.textMutedAnnouncements,
        marginTop: 10,
    },

    pressed: {
        opacity: 0.7,
    },

    postButton: {
        backgroundColor: colors.primary,
        minHeight: 48,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
    },

    postButtonText: {
        color: colors.onPrimary,
        fontSize: 16,
        fontWeight: "700",
    },

    // Edit / Delete row under each card (managers only)
    tools: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 10,
        marginTop: 12,
    },

    toolButton: {
        minHeight: 44,
        minWidth: 64,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },

    toolText: {
        fontSize: 14,
        fontWeight: "600",
        color: colors.textAccent,
    },

    // red text on the page: `danger` is a button fill and is too dim as text in Dark (4.3:1), this one passes AA
    toolDanger: {
        color: colors.dangerAnnouncements,
    },

    confirm: {
        backgroundColor: colors.dangerBackground,
        borderRadius: 12,
        padding: 14,
        marginTop: 12,
    },

    confirmText: {
        fontSize: 15,
        // the pink box is light in NYIT/Cosmo, so the page's white text wouldn't show; this dark text does
        color: colors.textOnSurface,
        marginBottom: 12,
    },

    confirmButtons: {
        flexDirection: "row",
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
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 16,
    },

    outlineButtonText: {
        color: colors.textAccent,
        fontSize: 15,
        fontWeight: "600",
    },

    retryButton: {
        marginTop: 18,
        minWidth: 140,
    },

    dangerButton: {
        minHeight: 46,
        borderRadius: 12,
        backgroundColor: colors.danger,
        alignItems: "center",
        justifyContent: "center",
    },

    dangerButtonText: {
        color: colors.onDanger,
        fontSize: 15,
        fontWeight: "700",
    },

    errorText: {
        color: colors.error,
        fontSize: 14,
        textAlign: "center",
        marginTop: 8,
        marginBottom: 12,
    },

});
