import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { currentSession } from "@/src/store/currentSession";
import type { ProcessResponse, SessionSummary } from "@/src/store/types";
import { colors, spacing } from "@/src/theme";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function Home() {
  const router = useRouter();
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recent, setRecent] = useState<SessionSummary[]>([]);

  const loadRecent = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND}/api/sessions`);
      if (r.ok) {
        const data: SessionSummary[] = await r.json();
        setRecent(data.slice(0, 2));
      }
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  const processBase64 = useCallback(
    async (base64: string) => {
      setProcessing(true);
      setErrorMsg(null);
      try {
        const resp = await fetch(`${BACKEND}/api/process-image`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_base64: base64 }),
        });
        if (!resp.ok) {
          const txt = await resp.text();
          throw new Error(`Servidor: ${resp.status} ${txt.slice(0, 120)}`);
        }
        const data: ProcessResponse = await resp.json();
        if (!data.tanks || data.tanks.length === 0) {
          throw new Error("No se detectaron estanques o pesos en la imagen.");
        }
        currentSession.set(data.tanks, base64, data.sheet_date ?? null);
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.push("/review");
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Error desconocido";
        setErrorMsg(msg);
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } finally {
        setProcessing(false);
      }
    },
    [router],
  );

  const pickFromCamera = useCallback(async () => {
    setErrorMsg(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg("Permiso de cámara denegado. Habilítalo en ajustes.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.7,
      exif: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.base64) {
      setErrorMsg("No se pudo leer la imagen.");
      return;
    }
    await processBase64(asset.base64);
  }, [processBase64]);

  const pickFromGallery = useCallback(async () => {
    setErrorMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg("Permiso de galería denegado. Habilítalo en ajustes.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.7,
      exif: false,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.base64) {
      setErrorMsg("No se pudo leer la imagen.");
      return;
    }
    await processBase64(asset.base64);
  }, [processBase64]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logoSquare}>
              <Text style={styles.logoText} testID="brand-logo">B</Text>
            </View>
            <View>
              <Text style={styles.brandName} testID="brand-name">BIOMETRÍA</Text>
              <Text style={styles.brandTag}>Captura de campo</Text>
            </View>
          </View>
        </View>

        {/* Hero / instructions */}
        <View style={styles.hero}>
          <Text style={styles.overline}>FLUJO</Text>
          <Text style={styles.heroTitle}>Fotografía. Extrae. Exporta.</Text>
          <Text style={styles.heroBody}>
            Captura la hoja de campo manuscrita. La IA extrae los pesos, detecta anomalías y genera tu Excel.
          </Text>
        </View>

        {/* Primary action */}
        <TouchableOpacity
          testID="btn-capture-camera"
          onPress={pickFromCamera}
          disabled={processing}
          activeOpacity={0.85}
          style={[styles.primaryBlock, processing && styles.disabled]}
        >
          {processing ? (
            <ActivityIndicator color={colors.textInverse} />
          ) : (
            <>
              <Feather name="camera" size={36} color={colors.textInverse} />
              <Text style={styles.primaryBlockTitle}>NUEVA CAPTURA</Text>
              <Text style={styles.primaryBlockSub}>Abrir cámara</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Secondary action */}
        <TouchableOpacity
          testID="btn-capture-gallery"
          onPress={pickFromGallery}
          disabled={processing}
          activeOpacity={0.85}
          style={[styles.secondaryBlock, processing && styles.disabled]}
        >
          <Feather name="image" size={22} color={colors.text} />
          <Text style={styles.secondaryBlockText}>SUBIR DESDE GALERÍA</Text>
        </TouchableOpacity>

        {/* Error */}
        {errorMsg ? (
          <View style={styles.errorBox} testID="error-box">
            <Feather name="alert-triangle" size={18} color={colors.anomaly.solid} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Recent activity */}
        <View style={styles.recentSection}>
          <View style={styles.recentHeader}>
            <Text style={styles.overline}>ACTIVIDAD RECIENTE</Text>
            <TouchableOpacity onPress={() => router.push("/history")} testID="link-history">
              <Text style={styles.linkText}>VER TODO →</Text>
            </TouchableOpacity>
          </View>
          {recent.length === 0 ? (
            <View style={styles.emptyRecent}>
              <Text style={styles.emptyText}>Aún no hay capturas guardadas.</Text>
            </View>
          ) : (
            <FlatList
              data={recent}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  testID={`recent-item-${item.id}`}
                  style={styles.recentItem}
                  onPress={() => router.push(`/session/${item.id}`)}
                  activeOpacity={0.85}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentTitle}>{item.tank_ids.join(" · ") || "—"}</Text>
                    <Text style={styles.recentMeta}>
                      {new Date(item.created_at).toLocaleString("es-ES")} · N={item.sample_count}
                    </Text>
                  </View>
                  {item.alert_count > 0 ? (
                    <View style={styles.alertBadge}>
                      <Text style={styles.alertBadgeText}>{item.alert_count} ALERTAS</Text>
                    </View>
                  ) : (
                    <Feather name="chevron-right" size={20} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </ScrollView>

      {/* Processing overlay */}
      {processing ? (
        <View style={styles.overlay} testID="processing-overlay">
          <View style={styles.overlayCard}>
            <ActivityIndicator size="large" color={colors.text} />
            <Text style={styles.overlayTitle}>ANALIZANDO IMAGEN…</Text>
            <Text style={styles.overlaySub}>Extrayendo pesos manuscritos con GPT-4o</Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { marginBottom: spacing.sm },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  logoSquare: {
    width: 44,
    height: 44,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: { color: colors.textInverse, fontWeight: "900", fontSize: 22 },
  brandName: { fontSize: 20, fontWeight: "900", letterSpacing: 1, color: colors.text },
  brandTag: { fontSize: 12, color: colors.textSecondary, letterSpacing: 0.5 },
  hero: { paddingVertical: spacing.sm, gap: 6 },
  overline: { fontSize: 11, fontWeight: "800", letterSpacing: 1.5, color: colors.textSecondary },
  heroTitle: { fontSize: 26, fontWeight: "900", color: colors.text, letterSpacing: -0.5 },
  heroBody: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  primaryBlock: {
    backgroundColor: colors.text,
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  primaryBlockTitle: {
    color: colors.textInverse,
    fontWeight: "900",
    fontSize: 18,
    letterSpacing: 1.5,
  },
  primaryBlockSub: { color: colors.textInverse, opacity: 0.7, fontSize: 12, letterSpacing: 0.5 },
  secondaryBlock: {
    borderWidth: 2,
    borderColor: colors.text,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  secondaryBlockText: { fontWeight: "900", letterSpacing: 1, color: colors.text, fontSize: 14 },
  disabled: { opacity: 0.5 },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.anomaly.bg,
    borderLeftWidth: 4,
    borderLeftColor: colors.anomaly.solid,
    padding: spacing.md,
  },
  errorText: { color: colors.anomaly.text, flex: 1, fontSize: 13, fontWeight: "600" },
  recentSection: { marginTop: spacing.md, gap: spacing.sm },
  recentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  linkText: { fontSize: 12, fontWeight: "800", color: colors.text, letterSpacing: 1 },
  emptyRecent: {
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: "dashed",
    padding: spacing.lg,
    alignItems: "center",
  },
  emptyText: { color: colors.textSecondary, fontSize: 13 },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  recentTitle: { fontWeight: "900", color: colors.text, fontSize: 15, letterSpacing: 0.5 },
  recentMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  alertBadge: {
    backgroundColor: colors.anomaly.solid,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  alertBadgeText: { color: colors.textInverse, fontWeight: "900", fontSize: 11, letterSpacing: 0.5 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(10,10,10,0.85)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  overlayCard: {
    backgroundColor: colors.bg,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
    minWidth: 260,
  },
  overlayTitle: {
    fontWeight: "900",
    color: colors.text,
    letterSpacing: 1.5,
    fontSize: 14,
    marginTop: spacing.sm,
  },
  overlaySub: { color: colors.textSecondary, fontSize: 12, textAlign: "center" },
});
