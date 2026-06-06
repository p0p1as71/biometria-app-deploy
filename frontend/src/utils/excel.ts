import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import * as XLSX from "xlsx";

import type { TankData } from "@/src/store/types";

function colorize(tank: TankData, idx: number): "anomaly" | "doubtful" | null {
  if (tank.anomaly_indices.includes(idx)) return "anomaly";
  if (tank.doubtful_indices.includes(idx)) return "doubtful";
  return null;
}

export async function generateAndShareExcel(
  tanks: TankData[],
  capturedAt: string,
): Promise<void> {
  const wb = XLSX.utils.book_new();

  for (const tank of tanks) {
    // Build sheet: header row, then weights in a 4-column grid plus a column for state
    const rows: (string | number)[][] = [];
    rows.push([`Estanque: ${tank.tank_id}`]);
    rows.push([`Fecha: ${new Date(capturedAt).toLocaleString("es-ES")}`]);
    rows.push([`Media: ${tank.mean} g`, `Desv. Est.: ${tank.std} g`, `N: ${tank.count}`, `Alertas: ${tank.alerts}`]);
    rows.push([]);
    rows.push(["#", "Peso (g)", "Estado"]);
    tank.weights.forEach((w, i) => {
      const c = colorize(tank, i);
      const state = c === "anomaly" ? "ANOMALIA" : c === "doubtful" ? "DUDOSO" : "OK";
      rows.push([i + 1, w, state]);
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    // Column widths
    ws["!cols"] = [{ wch: 6 }, { wch: 12 }, { wch: 12 }];

    // Apply color fills to state column
    tank.weights.forEach((_, i) => {
      const rowIdx = 5 + i; // header at 4, data from 5 (0-based)
      const cellAddr = XLSX.utils.encode_cell({ r: rowIdx, c: 2 });
      const c = colorize(tank, i);
      if (c && ws[cellAddr]) {
        ws[cellAddr].s = {
          fill: { fgColor: { rgb: c === "anomaly" ? "FECACA" : "FED7AA" } },
          font: { bold: true, color: { rgb: c === "anomaly" ? "991B1B" : "9A3412" } },
        };
      }
    });

    const sheetName = (tank.tank_id || "Estanque").slice(0, 28);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const wbOut: string = XLSX.write(wb, { type: "base64", bookType: "xlsx" });

  const filename = `biometria_${new Date(capturedAt).toISOString().replace(/[:.]/g, "-")}.xlsx`;

  if (Platform.OS === "web") {
    // Trigger browser download
    const binStr = atob(wbOut);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  // Native: write to cache, share
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "";
  const path = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(path, wbOut, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(path, {
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      dialogTitle: "Compartir Excel biométrico",
      UTI: "org.openxmlformats.spreadsheetml.sheet",
    });
  }
}
