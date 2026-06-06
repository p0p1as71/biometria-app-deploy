import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { SessionSummary } from "@/src/store/types";
import { colors, spacing } from "@/src/theme";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function HistoryScreen() {
  const router = useRouter();
  const [items, setItems] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND}/api/sessions`);
      if (r.ok) {
        const data: SessionSummary[] = await r.json();
        setItems(data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="btn-back" style={styles.iconBtn}>
          <Feather name="arrow-left" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>HISTORIAL</Text>
        <View style={styles.iconBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.text} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Feather name="archive" size={36} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>SIN CAPTURAS</Text>
          <Text style={styles.emptyBody}>
            Cuando guardes una sesión, aparecerá aquí con fecha, estanque y alertas.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => router.replace("/")}>
            <Text style={styles.primaryBtnText}>NUEVA CAPTURA</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.text}
            />
          }
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`history-item-${item.id}`}
              style={styles.item}
              onPress={() => router.push(`/session/${item.id}`)}
              activeOpacity={0.85}
            >
              <View style={styles.itemTop}>
                <Text style={styles.itemDate}>
                  {item.sheet_date
                    ? `HOJA: ${item.sheet_date}`
                    : new Date(item.created_at).toLocaleDateString("es-ES", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }) +
                      " · " +
                      new Date(item.created_at).toLocaleTimeString("es-ES", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                </Text>
                {item.alert_count > 0 ? (
                  <View style={styles.alertBadge}>
                    <Text style={styles.alertBadgeText}>{item.alert_count}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.itemTanks}>{item.tank_ids.join(" · ") || "—"}</Text>
              <View style={styles.itemBottom}>
                <Text style={styles.itemMeta}>
                  N = {item.sample_count}
                  {item.sheet_date
                    ? " · guardado " +
                      new Date(item.created_at).toLocaleDateString("es-ES", {
                        day: "2-digit",
                        month: "2-digit",
                      })
                    : ""}
                </Text>
                <Feather name="chevron-right" size={18} color={colors.text} />
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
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
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.sm },
  emptyTitle: { fontWeight: "900", fontSize: 18, letterSpacing: 1.5, color: colors.text, marginTop: spacing.sm },
  emptyBody: { color: colors.textSecondary, textAlign: "center", maxWidth: 280, marginBottom: spacing.md },
  primaryBtn: { backgroundColor: colors.text, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  primaryBtnText: { color: colors.textInverse, fontWeight: "900", letterSpacing: 1 },
  list: { padding: spacing.md, gap: spacing.sm },
  item: {
    borderWidth: 2,
    borderColor: colors.text,
    padding: spacing.md,
    gap: 6,
    marginBottom: spacing.sm,
  },
  itemTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemDate: { fontSize: 12, color: colors.textSecondary, letterSpacing: 0.5, fontWeight: "700" },
  itemTanks: { fontSize: 20, fontWeight: "900", color: colors.text, letterSpacing: -0.5 },
  itemBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  itemMeta: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5 },
  alertBadge: { backgroundColor: colors.anomaly.solid, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  alertBadgeText: { color: colors.textInverse, fontWeight: "900", fontSize: 11 },
});
