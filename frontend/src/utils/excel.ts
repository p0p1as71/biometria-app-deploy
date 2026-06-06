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

// Build a clean single-column sheet per tank:
//   A1  -> tank_id
//   A2..A(N+1) -> weights (one per row)
// Cells of anomalies / doubtful are color-filled (red / orange).
export async function generateAndShareExcel(
  tanks: TankData[],
  capturedAt: string,
): Promise<void> {
  const wb = XLSX.utils.book_new();

  for (const tank of tanks) {
    const rows: (string | number)[][] = [];
    rows.push([tank.tank_id || "Estanque"]);
    for (const w of tank.weights) {
      rows.push([w]);
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 14 }];

    // Header cell styling
    const headerAddr = XLSX.utils.encode_cell({ r: 0, c: 0 });
    if (ws[headerAddr]) {
      ws[headerAddr].s = {
        font: { bold: true, sz: 14 },
        alignment: { horizontal: "center" },
      };
    }

    // Color anomaly / doubtful cells on the weight column
    tank.weights.forEach((_, i) => {
      const rowIdx = 1 + i; // 0-based; data starts at row 1
      const cellAddr = XLSX.utils.encode_cell({ r: rowIdx, c: 0 });
      const c = colorize(tank, i);
      if (c && ws[cellAddr]) {
        ws[cellAddr].s = {
          fill: { fgColor: { rgb: c === "anomaly" ? "FECACA" : "FED7AA" } },
          font: { bold: true, color: { rgb: c === "anomaly" ? "991B1B" : "9A3412" } },
          alignment: { horizontal: "center" },
        };
      } else if (ws[cellAddr]) {
        ws[cellAddr].s = { alignment: { horizontal: "center" } };
      }
    });

    const sheetName = (tank.tank_id || "Estanque").slice(0, 28);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const wbOut: string = XLSX.write(wb, { type: "base64", bookType: "xlsx" });

  const filename = `biometria_${new Date(capturedAt).toISOString().replace(/[:.]/g, "-")}.xlsx`;

  if (Platform.OS === "web") {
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
