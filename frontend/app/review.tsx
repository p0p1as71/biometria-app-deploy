import { Feather } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { currentSession } from "@/src/store/currentSession";
import type { TankData } from "@/src/store/types";
import { colors, spacing } from "@/src/theme";
import { generateAndShareExcel } from "@/src/utils/excel";

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL;

type CellState = "normal" | "anomaly" | "doubtful";

function cellState(tank: TankData, idx: number): CellState {
  if (tank.anomaly_indices.includes(idx)) return "anomaly";
  if (tank.doubtful_indices.includes(idx)) return "doubtful";
  return "normal";
}

export default function ReviewScreen() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const { width } = useWindowDimensions();

  const tanks = currentSession.tanks;
  const imageB64 = currentSession.imageBase64;
  const capturedAt = currentSession.capturedAt ?? new Date().toISOString();
  const [sheetDate, setSheetDate] = useState<string | null>(currentSession.sheetDate);
  const [editingDate, setEditingDate] = useState(false);
  const [dateInput, setDateInput] = useState("");

  const totalAlerts = useMemo(() => tanks.reduce((s, t) => s + t.alerts, 0), [tanks]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const resp = await fetch(`${BACKEND}/api/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tanks,
          sheet_date: sheetDate,
          image_base64: imageB64,
        }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      setSavedMsg("Sesión guardada");
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (e) {
      setSavedMsg(e instanceof Error ? `Error: ${e.message}` : "Error al guardar");
      setTimeout(() => setSavedMsg(null), 3500);
    } finally {
      setSaving(false);
    }
  }, [tanks, imageB64, sheetDate]);

  const handleExcel = useCallback(async () => {
    try {
      await generateAndShareExcel(tanks, capturedAt, sheetDate);
      setSavedMsg(Platform.OS === "web" ? "Excel descargado" : "Excel listo para compartir");
      setTimeout(() => setSavedMsg(null), 2500);
      handleSave();
    } catch (e) {
      setSavedMsg(e instanceof Error ? `Error: ${e.message}` : "Error al exportar");
      setTimeout(() => setSavedMsg(null), 3500);
    }
  }, [tanks, capturedAt, sheetDate, handleSave]);

  const normalizeDateInput = (raw: string): string | null => {
    const s = raw.trim();
    if (!s) return null;
    // Already ISO YYYY-MM-DD
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      const [, y, mo, d] = m;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    // D-M-YY or DD-MM-YYYY (with - / .)
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (m) {
      const [, d, mo, y] = m;
      const yy = y.length === 2 ? `20${y}` : y.padStart(4, "0");
      return `${yy}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return null;
  };

  const handleSaveDate = useCallback(() => {
    const iso = normalizeDateInput(dateInput);
    if (!iso) {
      setSavedMsg("Formato no válido. Usa DD-MM-YYYY o YYYY-MM-DD");
      setTimeout(() => setSavedMsg(null), 3000);
      return;
    }
    setSheetDate(iso);
    currentSession.sheetDate = iso;
    setEditingDate(false);
    setSavedMsg("Fecha actualizada");
    setTimeout(() => setSavedMsg(null), 2000);
  }, [dateInput]);

  const openEditDate = useCallback(() => {
    setDateInput(sheetDate || "");
    setEditingDate(true);
  }, [sheetDate]);

  if (tanks.length === 0) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.emptyState}>
          <Feather name="alert-circle" size={36} color={colors.textSecondary} />
          <Text style={styles.emptyTitle}>Sin datos de revisión</Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={() => router.replace("/")}>
            <Text style={styles.primaryBtnText}>VOLVER A CAPTURAR</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const cols = width < 360 ? 3 : width < 600 ? 4 : 5;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="btn-back" style={styles.iconBtn}>
          <Feather name="arrow-left" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>REVISIÓN</Text>
        <TouchableOpacity
          onPress={() => setPhotoOpen(true)}
          testID="btn-view-photo"
          style={styles.iconBtn}
          disabled={!imageB64}
        >
          <Feather name="image" size={22} color={imageB64 ? colors.text : colors.textDisabled} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Sheet date - tappable to edit */}
        <TouchableOpacity
          style={styles.dateBar}
          onPress={openEditDate}
          activeOpacity={0.7}
          testID="sheet-date-bar"
        >
          <Feather name="calendar" size={16} color={sheetDate ? colors.text : colors.textSecondary} />
          <Text
            style={[
              styles.dateBarText,
              !sheetDate && { color: colors.textSecondary },
            ]}
          >
            {sheetDate ? `FECHA HOJA: ${sheetDate}` : "FECHA NO DETECTADA — TOCA PARA EDITAR"}
          </Text>
          <Feather name="edit-2" size={14} color={colors.text} />
        </TouchableOpacity>

        {/* Global alert banner */}
        {totalAlerts > 0 ? (
          <View style={styles.alertBanner} testID="alerts-banner">
            <Feather name="alert-triangle" size={18} color={colors.anomaly.solid} />
            <Text style={styles.alertBannerText}>
              {totalAlerts} {totalAlerts === 1 ? "alerta" : "alertas"} detectadas. Verifica los datos resaltados.
            </Text>
          </View>
        ) : (
          <View style={styles.okBanner}>
            <Feather name="check-circle" size={18} color={colors.normal.solid} />
            <Text style={styles.okBannerText}>Sin anomalías estadísticas detectadas.</Text>
          </View>
        )}

        {/* Tanks */}
        {tanks.map((tank, ti) => (
          <View key={ti} style={styles.tankBlock}>
            <View style={styles.tankHeader}>
              <View>
                <Text style={styles.overline}>ESTANQUE</Text>
                <Text style={styles.tankId} testID={`tank-id-${ti}`}>{tank.tank_id}</Text>
              </View>
              <View style={styles.tankHeaderRight}>
                <View
                  style={[
                    styles.countPill,
                    tank.count >= 200 ? styles.countPillOk : styles.countPillWarn,
                  ]}
                  testID={`count-pill-${ti}`}
                >
                  <Text
                    style={[
                      styles.countPillText,
                      tank.count >= 200 ? styles.countPillTextOk : styles.countPillTextWarn,
                    ]}
                  >
                    {tank.count}/200
                  </Text>
                </View>
                {tank.alerts > 0 ? (
                  <View style={styles.tankAlertPill}>
                    <Text style={styles.tankAlertText}>{tank.alerts} ALERTAS</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
              <StatCell label="N" value={String(tank.count)} testID={`stat-count-${ti}`} />
              <StatCell label="MEDIA" value={`${tank.mean} g`} testID={`stat-mean-${ti}`} />
              <StatCell label="DESV" value={`${tank.std} g`} testID={`stat-std-${ti}`} />
              <StatCell
                label="ALERTAS"
                value={String(tank.alerts)}
                emphasis={tank.alerts > 0}
                testID={`stat-alerts-${ti}`}
              />
            </View>

            {/* Data grid */}
            <View style={styles.grid}>
              {tank.weights.map((w, i) => {
                const state = cellState(tank, i);
                const bg =
                  state === "anomaly"
                    ? colors.anomaly.bg
                    : state === "doubtful"
                      ? colors.doubtful.bg
                      : colors.bg;
                const border =
                  state === "anomaly"
                    ? colors.anomaly.border
                    : state === "doubtful"
                      ? colors.doubtful.border
                      : colors.border;
                const textColor =
                  state === "anomaly"
                    ? colors.anomaly.text
                    : state === "doubtful"
                      ? colors.doubtful.text
                      : colors.text;
                return (
                  <View
                    key={i}
                    testID={`cell-${ti}-${i}-${state}`}
                    style={[
                      styles.cell,
                      {
                        backgroundColor: bg,
                        borderColor: border,
                        width: `${100 / cols}%`,
                      },
                    ]}
                  >
                    <Text style={styles.cellIdx}>{i + 1}</Text>
                    <Text style={[styles.cellWeight, { color: textColor }]}>{w}</Text>
                    {state !== "normal" ? (
                      <Text style={[styles.cellTag, { color: textColor }]}>
                        {state === "anomaly" ? "±2.5σ" : "DUDOSO"}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {/* Legend */}
        <View style={styles.legend}>
          <LegendChip color={colors.anomaly.solid} label="Anomalía ±2.5σ" />
          <LegendChip color={colors.doubtful.solid} label="Dudoso" />
          <LegendChip color={colors.normal.solid} label="Normal" />
        </View>
      </ScrollView>

      {/* Floating toast above bottom bar */}
      {savedMsg ? (
        <View style={styles.toast} testID="toast" pointerEvents="none">
          <Feather name="check" size={16} color={colors.textInverse} />
          <Text style={styles.toastText}>{savedMsg}</Text>
        </View>
      ) : null}

      {/* Sticky bottom actions */}
      <SafeAreaView edges={["bottom"]} style={styles.bottomBar}>
        <TouchableOpacity
          testID="btn-save"
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}
          style={[styles.secondaryAction, saving && { opacity: 0.5 }]}
        >
          {saving ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <>
              <Feather name="save" size={20} color={colors.text} />
              <Text style={styles.secondaryActionText}>GUARDAR</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          testID="btn-generate-excel"
          onPress={handleExcel}
          activeOpacity={0.85}
          style={styles.primaryAction}
        >
          <Feather name="share-2" size={20} color={colors.textInverse} />
          <Text style={styles.primaryActionText}>EXCEL + COMPARTIR</Text>
        </TouchableOpacity>
      </SafeAreaView>

      {/* Photo modal */}
      <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPhotoOpen(false)}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>FOTO ORIGINAL</Text>
              <TouchableOpacity onPress={() => setPhotoOpen(false)} testID="btn-close-photo">
                <Feather name="x" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>
            {imageB64 ? (
              <Image
                source={{ uri: `data:image/jpeg;base64,${imageB64}` }}
                style={styles.modalImage}
                contentFit="contain"
              />
            ) : (
              <Text style={styles.emptyText}>Sin imagen disponible.</Text>
            )}
          </View>
        </Pressable>
      </Modal>

      {/* Date edit modal */}
      <Modal
        visible={editingDate}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingDate(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditingDate(false)}>
          <Pressable style={styles.dateModalCard} onPress={(e) => e.stopPropagation?.()}>
            <Text style={styles.modalTitle}>EDITAR FECHA HOJA</Text>
            <Text style={styles.dateHint}>
              Formato: DD-MM-YYYY o YYYY-MM-DD (ej: 01-06-2026)
            </Text>
            <TextInput
              testID="date-input"
              style={styles.dateInputBox}
              value={dateInput}
              onChangeText={setDateInput}
              placeholder="01-06-2026"
              placeholderTextColor={colors.textDisabled}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View style={styles.dateModalActions}>
              <TouchableOpacity
                style={styles.dateModalCancel}
                onPress={() => setEditingDate(false)}
                testID="btn-cancel-date"
              >
                <Text style={styles.dateModalCancelText}>CANCELAR</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dateModalSave}
                onPress={handleSaveDate}
                testID="btn-save-date"
              >
                <Text style={styles.dateModalSaveText}>GUARDAR</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function StatCell({
  label,
  value,
  emphasis,
  testID,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.statCell, emphasis && styles.statCellEmphasis]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text
        testID={testID}
        style={[styles.statValue, emphasis && { color: colors.anomaly.solid }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    </View>
  );
}

function LegendChip({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendChip}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const MONO = { fontFamily: "Courier" as const };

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
  body: { padding: spacing.md, paddingBottom: spacing.xxl + 80, gap: spacing.md },
  alertBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.anomaly.bg,
    borderLeftWidth: 4,
    borderLeftColor: colors.anomaly.solid,
    padding: spacing.md,
  },
  alertBannerText: { color: colors.anomaly.text, fontWeight: "700", flex: 1, fontSize: 13 },
  okBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.normal.bg,
    borderLeftWidth: 4,
    borderLeftColor: colors.normal.solid,
    padding: spacing.md,
  },
  okBannerText: { color: colors.normal.text, fontWeight: "700", flex: 1, fontSize: 13 },
  tankBlock: { borderWidth: 2, borderColor: colors.text, padding: spacing.sm, gap: spacing.sm },
  tankHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  overline: { fontSize: 10, fontWeight: "800", letterSpacing: 1.5, color: colors.textSecondary },
  tankId: { fontSize: 28, fontWeight: "900", color: colors.text, letterSpacing: -0.5, ...MONO },
  tankAlertPill: { backgroundColor: colors.anomaly.solid, paddingHorizontal: 12, paddingVertical: 6 },
  tankAlertText: { color: colors.textInverse, fontWeight: "900", fontSize: 11, letterSpacing: 1 },
  statsRow: { flexDirection: "row" },
  statCell: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.text,
    padding: spacing.sm,
    gap: 2,
    marginLeft: -1,
  },
  statCellEmphasis: { backgroundColor: colors.anomaly.bg },
  statLabel: { fontSize: 9, fontWeight: "800", letterSpacing: 1, color: colors.textSecondary },
  statValue: { fontSize: 16, fontWeight: "900", color: colors.text, ...MONO },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    borderWidth: 1,
    padding: 6,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 60,
    marginTop: -1,
    marginLeft: -1,
  },
  cellIdx: { fontSize: 9, color: colors.textSecondary, fontWeight: "700" },
  cellWeight: { fontSize: 16, fontWeight: "900", ...MONO },
  cellTag: { fontSize: 8, fontWeight: "900", letterSpacing: 0.5, marginTop: 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingTop: spacing.sm },
  legendChip: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 14, height: 14 },
  legendText: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  bottomBar: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 2,
    borderTopColor: colors.text,
  },
  primaryAction: {
    flex: 2,
    backgroundColor: colors.text,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 56,
  },
  primaryActionText: { color: colors.textInverse, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
  secondaryAction: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.text,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: 56,
  },
  secondaryActionText: { color: colors.text, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg, gap: spacing.md },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  emptyText: { color: colors.textSecondary, padding: spacing.md, textAlign: "center" },
  primaryBtn: { backgroundColor: colors.text, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  primaryBtnText: { color: colors.textInverse, fontWeight: "900", letterSpacing: 1 },
  toast: {
    position: "absolute",
    bottom: 110,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    zIndex: 1000,
    left: spacing.md,
    right: spacing.md,
    justifyContent: "center",
  },
  toastText: { color: colors.textInverse, fontWeight: "800", fontSize: 12, letterSpacing: 0.5 },
  dateBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderLeftWidth: 4,
    borderLeftColor: colors.text,
  },
  dateBarText: { fontWeight: "900", letterSpacing: 1, color: colors.text, fontSize: 13 },
  tankHeaderRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  countPill: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 2 },
  countPillOk: { backgroundColor: colors.normal.bg, borderColor: colors.normal.solid },
  countPillWarn: { backgroundColor: colors.doubtful.bg, borderColor: colors.doubtful.solid },
  countPillText: { fontWeight: "900", fontSize: 11, letterSpacing: 0.8, fontFamily: "Courier" },
  countPillTextOk: { color: colors.normal.text },
  countPillTextWarn: { color: colors.doubtful.text },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(10,10,10,0.92)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.md,
  },
  modalCard: { backgroundColor: colors.bg, width: "100%", maxHeight: "85%", padding: spacing.md },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  modalTitle: { fontWeight: "900", letterSpacing: 1.5, color: colors.text, fontSize: 14 },
  modalImage: { width: "100%", aspectRatio: 0.75, backgroundColor: colors.surface },
  dateModalCard: { backgroundColor: colors.bg, width: "100%", padding: spacing.md, gap: spacing.sm },
  dateHint: { color: colors.textSecondary, fontSize: 12 },
  dateInputBox: {
    borderWidth: 2,
    borderColor: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    fontFamily: "Courier",
  },
  dateModalActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  dateModalCancel: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.text,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  dateModalCancelText: { color: colors.text, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
  dateModalSave: {
    flex: 1,
    backgroundColor: colors.text,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  dateModalSaveText: { color: colors.textInverse, fontWeight: "900", letterSpacing: 1, fontSize: 13 },
});
