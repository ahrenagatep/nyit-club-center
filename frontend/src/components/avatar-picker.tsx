// tappable profile picture: choose a photo from the library, upload it, and update the logged-in user.

import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { ChatAvatar } from "@/components/chat-avatar";
import type { ThemeColors } from "@/constants/theme";
import { API_URL, ApiError, usersApi } from "@/lib/api";
import { useAuth } from "@/state/auth";
import { useThemedStyles } from "@/state/theme";

import { AppIcon } from "@/components/app-icon";
import * as FileSystem from "expo-file-system/legacy";

const MAX_BYTES = 2 * 1024 * 1024; // same 2MB limit as the backend

export function AvatarPicker({ size = 72 }: { size?: number }) {
  const styles = useThemedStyles(createStyles);
  const { session, user, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const name = user?.first_name || user?.username || "Student";

  async function pickAndUpload() {
    if (!session || busy) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true, // lets the user crop to a square
      aspect: [1, 1],
      quality: 0.5, // smaller file so it stays under 2MB
    });
    if (result.canceled) return;

    setBusy(true);
    setError("");
    try {
      const asset = result.assets[0];

      if (Platform.OS !== "web") {
        const nativeType =
          asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
        const res = await FileSystem.uploadAsync(
          `${API_URL}/users/me/avatar`,
          asset.uri,
          {
            httpMethod: "PUT",
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
            headers: {
              "Content-Type": nativeType,
              Authorization: `Bearer ${session.access_token}`,
            },
          },
        );
        const data = JSON.parse(res.body || "{}");
        if (res.status !== 200)
          throw new ApiError(
            res.status,
            data.error ?? `Upload failed (${res.status})`,
          );
        await updateUser(data.user);
        return;
      }

      const raw = await (await fetch(asset.uri)).blob();
      const type = asset.mimeType === "image/png" ? "image/png" : "image/jpeg"; // the picker re-encodes to JPEG at quality 0.5
      const blob = new Blob([raw], { type });

      if (blob.type !== "image/jpeg" && blob.type !== "image/png") {
        setError("Please choose a JPEG or PNG image.");
        return;
      }
      if (blob.size > MAX_BYTES) {
        setError("That image is over 2MB. Try a smaller one.");
        return;
      }

      const { user: updated } = await usersApi.uploadAvatar(
        session.access_token,
        blob,
      );
      await updateUser(updated);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : `Upload failed: ${String(e)}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!session || busy) return;
    setBusy(true);
    setError("");
    try {
      const { user: updated } = await usersApi.removeAvatar(
        session.access_token,
      );
      await updateUser(updated);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Couldn't remove your picture.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={pickAndUpload}
        disabled={busy}
        style={({ pressed }) => pressed && styles.pressed}
        accessibilityRole="button"
        accessibilityLabel="Change profile picture"
      >
        {/* key resets ChatAvatar's "broken image" state when the URL changes */}
        <ChatAvatar
          key={user?.profile_image ?? "none"}
          name={name}
          imageUrl={user?.profile_image}
          size={size}
        />
        {/* small camera badge so it's obvious the picture can be changed */}
        <View style={styles.badge}>
          <AppIcon name="camera" size={22} />
        </View>
      </Pressable>

      {busy ? <Text style={styles.hint}>Saving…</Text> : null}
      {user?.profile_image && !busy ? (
        <Pressable
          onPress={remove}
          accessibilityRole="button"
          accessibilityLabel="Remove profile picture"
        >
          <Text style={styles.link}>Remove photo</Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: { alignItems: "center" },
    pressed: { opacity: 0.7 },
    // the picker sits inside Profile's card (`surface`), so its text uses the *OnSurface jobs
    hint: { marginTop: 6, fontSize: 13, color: colors.textOnSurface },
    link: { marginTop: 6, fontSize: 13, color: colors.textAccentOnSurface },
    error: { marginTop: 6, fontSize: 13, color: colors.textOnSurface },
    badge: {
      position: "absolute",
      left: -2,
      top: -2,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: "#FFFFFF", // the icon is dark, so a white circle keeps it readable in every theme
      borderWidth: 2,
      borderColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
  });
