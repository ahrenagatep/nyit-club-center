/** Profile to ADMIN PAGE */

import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { ScreenHeader } from "@/components/screen-header";
import type { ThemeColors } from "@/constants/theme";
import { ApiError, clubRequestsApi, type ApiClubRequest } from "@/lib/api";
import { useAuth } from "@/state/auth";
import { useTheme, useThemedStyles } from "@/state/theme";

function errorMessage(e: unknown, fallback: string) {
    if (e instanceof ApiError && e.status === 401) return "Your sessions has expired. Please log in again.";
    if (e instanceof ApiError && e.status === 403) return "You do not have permission to access this resource.";
    return e instanceof Error ? e.message : fallback;
}

function requesterName(request: ApiClubRequest) {
    const full = [request.requester_first_name, request.requester_last_name].filter(Boolean).join(" ");
    return full || request.requester_username || "A student";
}

function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function AdminScreen() {
    const styles = useThemedStyles(createStyles);
    const { colors } = useTheme();
    const { session, user } = useAuth();
    const isAdmin = user?.role === "admin";
    //const isAdmin = true; // temp for testing*****************

    const [requests, setRequests] = useState<ApiClubRequest[]>([]); // the waiting requests
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // which card is busy saving, and which card is writing a rejection reason
    const [busyId, setBusyId] = useState<number | null>(null);
    const [rejectingId, setRejectingId] = useState<number | null>(null);
    const [reason, setReason] = useState("");

    //load the waiting requests every time the page opens
    useFocusEffect(
        useCallback(() => {
            if (!session || !isAdmin) return;
            clubRequestsApi
                .pending(session.access_token)
                .then((rows) => {
                    setRequests(rows);
                    setError("");
                })
                .catch((e) => setError(errorMessage(e, "Couldn't load club requests")))
                .finally(() => setLoading(false));
        }, [session, isAdmin]),
    );
    //request leaves list after aproving or rejecting
    const removeFromList = (id: number) => setRequests((list) => list.filter((r) => r.request_id !== id));
    const approve = async (id: number) => {
        if (!session || busyId !== null)
            return;
        setBusyId(id);
        setError("");
        try {
            await clubRequestsApi.approve(id, session.access_token);
            removeFromList(id);
        } catch (e) {
            setError(errorMessage(e, "Couldn't approve club request"));
        } finally {
            setBusyId(null);
        }
    };

    const reject = async (id: number) => {
        if (!session || busyId !== null)
            return;
        if (!reason.trim()) {
            setError("write reason on what student should change.");
            return;
        }
        setBusyId(id);
        setError("");
        try {
            await clubRequestsApi.reject(id, session.access_token, reason.trim());
            removeFromList(id);
            setRejectingId(null);
            setReason("");
        } catch (e) {
            setError(errorMessage(e, "couldn't reject club"));
        } finally {
            setBusyId(null);
        }
    };




    if (!isAdmin) {
        return (
            <View style={styles.container}>
                <ScreenHeader title="Admin" />
                <Text style={styles.notice}>You do not have permission to access this page.</Text>
            </View>
        );
    }



    return (
        <View style={styles.container}>
            <ScreenHeader title="Admin" subtitle="Manage club requests" />

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.sectionTitle} accessibilityRole="header">Club requests</Text>

                {error ? <Text style={styles.errorText} accessibilityRole="alert">{error}</Text> : null}

                {loading ? (
                    // spinner while it loads
                    <ActivityIndicator style={styles.loading} color={colors.primary} />
                ) : requests.length === 0 ? (
                    // nothing waiting
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>You're all caught up</Text>
                        <Text style={styles.cardText}>New club requests will show up here.</Text>
                    </View>
                ) : (
                    // one card per waiting request, oldest first
                    requests.map((request) => {
                        const busy = busyId === request.request_id;
                        const rejecting = rejectingId === request.request_id;

                        return (
                            <View key={request.request_id} style={styles.card}>
                                <Text style={styles.cardTitle}>{request.name}</Text>
                                <Text style={styles.cardText}>
                                    {request.category} · requested by {requesterName(request)} on {formatDate(request.created_at)}
                                </Text>
                                {request.requester_email ? (
                                    <Text style={styles.cardText}>{request.requester_email}</Text>
                                ) : null}
                                <Text style={styles.description}>{request.description}</Text>

                                {rejecting ? (
                                    // reject, step 2: the admin writes a reason first
                                    <View style={styles.rejectBox}>
                                        <Text style={styles.label}>Reason for the student</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={reason}
                                            onChangeText={setReason}
                                            placeholder="e.g. A similar club already exists."
                                            placeholderTextColor={colors.placeholderOnSurface}
                                            multiline={true}
                                            textAlignVertical="top"
                                            maxLength={500}
                                            editable={!busy}
                                            accessibilityLabel="Reason for the student"
                                        />
                                        <View style={styles.buttonRow}>
                                            <Pressable
                                                style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                                                onPress={() => {
                                                    setRejectingId(null);
                                                    setReason("");
                                                }}
                                                disabled={busy}
                                                accessibilityRole="button"
                                            >
                                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                                            </Pressable>
                                            <Pressable
                                                style={({ pressed }) => [styles.dangerButton, pressed && styles.pressed]}
                                                onPress={() => reject(request.request_id)}
                                                disabled={busy}
                                                accessibilityRole="button"
                                            >
                                                {busy ? (
                                                    <ActivityIndicator color={colors.onDanger} />
                                                ) : (
                                                    <Text style={styles.dangerButtonText}>Reject</Text>
                                                )}
                                            </Pressable>
                                        </View>
                                    </View>
                                ) : (
                                    // reject, step 1, or approve
                                    <View style={styles.buttonRow}>
                                        <Pressable
                                            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
                                            onPress={() => {
                                                setRejectingId(request.request_id);
                                                setReason("");
                                            }}
                                            disabled={busy}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.secondaryButtonText}>Reject…</Text>
                                        </Pressable>
                                        <Pressable
                                            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                                            onPress={() => approve(request.request_id)}
                                            disabled={busy}
                                            accessibilityRole="button"
                                        >
                                            {busy ? (
                                                <ActivityIndicator color={colors.onPrimaryOnSurface} />
                                            ) : (
                                                <Text style={styles.primaryButtonText}>Approve</Text>
                                            )}
                                        </Pressable>
                                    </View>
                                )}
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
        paddingBottom: 40,
    },
    notice: {
        margin: 20,
        fontSize: 16,
        color: colors.text,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: "bold",
        color: colors.text,
        marginBottom: 12,
    },
    // each request is a card (`surface`), so everything drawn inside it uses the *OnSurface jobs
    card: {
        borderWidth: 1,
        borderColor: colors.borderAnnouncements,
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        backgroundColor: colors.surface,
    },
    cardTitle: {
        fontSize: 17,
        fontWeight: "bold",
        color: colors.textOnSurface,
    },
    cardText: {
        fontSize: 14,
        color: colors.textMutedOnSurface,
        marginTop: 4,
    },
    loading: {
        marginTop: 30,
    },
    pressed: {
        opacity: 0.7,
    },
    errorText: {
        color: colors.danger,
        fontSize: 14,
        marginBottom: 12,
    },
    description: {
        fontSize: 15,
        lineHeight: 21,
        color: colors.textOnSurface,
        marginTop: 10,
    },
    rejectBox: {
        marginTop: 12,
    },
    label: {
        fontSize: 14,
        fontWeight: "600",
        color: colors.textLabelOnSurface,
        marginBottom: 6,
    },
    input: {
        minHeight: 90,
        borderWidth: 1,
        borderColor: colors.borderOnSurface,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 16,
        color: colors.textInput,
        backgroundColor: colors.inputBackground,
    },
    buttonRow: {
        flexDirection: "row",
        gap: 10,
        marginTop: 14,
    },
    primaryButton: {
        flex: 1,
        minHeight: 46,
        borderRadius: 12,
        backgroundColor: colors.primaryOnSurface,
        justifyContent: "center",
        alignItems: "center",
    },
    primaryButtonText: {
        color: colors.onPrimaryOnSurface,
        fontSize: 16,
        fontWeight: "bold",
    },
    secondaryButton: {
        flex: 1,
        minHeight: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.borderOnSurface,
        justifyContent: "center",
        alignItems: "center",
    },
    secondaryButtonText: {
        color: colors.textOnSurface,
        fontSize: 16,
        fontWeight: "600",
    },
    dangerButton: {
        flex: 1,
        minHeight: 46,
        borderRadius: 12,
        backgroundColor: colors.danger,
        justifyContent: "center",
        alignItems: "center",
    },
    dangerButtonText: {
        color: colors.onDanger,
        fontSize: 16,
        fontWeight: "bold",
    },




})