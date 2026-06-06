import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { currentSession } from "@/src/store/currentSession";
import type { SessionDetail } from "@/src/store/types";
import { colors, spacing } from "@/src/theme";
import { generateAndShareExcel } from "@/src/utils/excel";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const r = await fetch(`${BACKEND}/api/sessions/${id}`);
        if (r.ok) {
          const data: SessionDetail = await r.json();
          if (mounted) setSession(data);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  const openInReview = useCallback(() => {
    if (!session) return;
    currentSession.set(session.tanks, session.image_base64 ?? null, session.sheet_date ?? null);
    router.push("/review");
  }, [session, router]);

  const exportExcel = useCallback(async () => {
    if (!session) return;
    setExporting(true);
    try {
      await generateAndShareExcel(session.tanks, session.created_at, session.sheet_date);
    } finally {
      setExporting(false);
    }
  }, [session]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="btn-back" style={styles.iconBtn}>
          <Feather name="arrow-left" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>SESIÓN</Text>
        <View style={styles.iconBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : !session ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>Sesión no encontrada.</Text>
        </View>
      ) : (
        <View style={styles.body}>
          {session.sheet_date ? (
            <>
              <Text style={styles.overline}>FECHA HOJA</Text>
              <Text style={styles.bigText}>{session.sheet_date}</Text>
              <View style={{ height: spacing.sm }} />
            </>
          ) : null}
          <Text style={styles.overline}>GUARDADO</Text>
          <Text style={styles.bigText}>{new Date(session.created_at).toLocaleString("es-ES")}</Text>

          <View style={{ height: spacing.md }} />

          {session.tanks.map((tank, i) => (
            <View key={i} style={styles.tankCard}>
              <Text style={styles.overline}>ESTANQUE</Text>
              <Text style={styles.tankId}>{tank.tank_id}</Text>
              <View style={styles.row}>
                <Stat label="N" value={String(tank.count)} />
                <Stat label="MEDIA" value={`${tank.mean} g`} />
                <Stat label="DESV" value={`${tank.std} g`} />
                <Stat label="ALERTAS" value={String(tank.alerts)} emphasis={tank.alerts > 0} />
              </View>
            </View>
          ))}

          <View style={{ flex: 1 }} />

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={openInReview}
            testID="btn-open-review"
          >
            <Feather name="eye" size={20} color={colors.text} />
            <Text style={styles.secondaryBtnText}>VER DETALLE</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryBtn, exporting && { opacity: 0.5 }]}
            onPress={exportExcel}
            disabled={exporting}
            testID="btn-export-excel"
          >
            {exporting ? (
              <ActivityIndicator color={colors.textInverse} />
            ) : (
              <>
                <Feather name="share-2" size={20} color={colors.textInverse} />
                <Text style={styles.primaryBtnText}>EXCEL + COMPARTIR</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

function Stat({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <View style={statStyles.cell}>
      <Text style={statStyles.label}>{label}</Text>
      <Text style={[statStyles.value, emphasis && { color: colors.anomaly.solid }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    borderBottomWidth: 2,
    borderBottomColor: colors.text,
  },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "900", letterSpacing: 2, color: colors.text },
  body: { flex: 1, padding: spacing.md },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { color: colors.textSecondary },
  overline: { fontSize: 10, fontWeight: "800", letterSpacing: 1.5, color: colors.textSecondary },
  bigText: { fontSize: 18, fontWeight: "800", color: colors.text },
  tankCard: { borderWidth: 2, borderColor: colors.text, padding: spacing.md, marginBottom: spacing.sm },
  tankId: { fontSize: 28, fontWeight: "900", color: colors.text, marginVertical: 4 },
  row: { flexDirection: "row", marginTop: spacing.sm },
  secondaryBtn: {
    borderWidth: 2,
    borderColor: colors.text,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  secondaryBtnText: { color: colors.text, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
  primaryBtn: {
    backgroundColor: colors.text,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  primaryBtnText: { color: colors.textInverse, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
});

const statStyles = StyleSheet.create({
  cell: { flex: 1, borderWidth: 1, borderColor: colors.text, padding: spacing.sm, marginLeft: -1 },
  label: { fontSize: 9, fontWeight: "800", letterSpacing: 1, color: colors.textSecondary },
  value: { fontSize: 16, fontWeight: "900", color: colors.text, fontFamily: "Courier" },
});
