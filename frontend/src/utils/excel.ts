import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import * as XLSX from "xlsx";

import type { TankData } from "@/src/store/types";

function stateLabel(tank: TankData, idx: number): "OK" | "ANOMALIA" | "DUDOSO" {
  if (tank.anomaly_indices.includes(idx)) return "ANOMALIA";
  if (tank.doubtful_indices.includes(idx)) return "DUDOSO";
  return "OK";
}

// One sheet per tank.
//   A1 = tank_id (the title — single header above the column)
//   A2..A(N+1) = weights
//   B2..B(N+1) = Estado (OK / ANOMALIA / DUDOSO)
// Weight cells of anomalies/doubtful are color-filled.
export async function generateAndShareExcel(
  tanks: TankData[],
  capturedAt: string,
  sheetDate?: string | null,
): Promise<void> {
  const wb = XLSX.utils.book_new();

  for (const tank of tanks) {
    const rows: (string | number)[][] = [];
    rows.push([tank.tank_id || "Estanque", ""]);
    for (let i = 0; i < tank.weights.length; i++) {
      rows.push([tank.weights[i], stateLabel(tank, i)]);
    }

    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 14 }, { wch: 14 }];

    const headerAddr = XLSX.utils.encode_cell({ r: 0, c: 0 });
    if (ws[headerAddr]) {
      ws[headerAddr].s = {
        font: { bold: true, sz: 14 },
        alignment: { horizontal: "center" },
      };
    }

    tank.weights.forEach((_, i) => {
      const rowIdx = 1 + i;
      const weightAddr = XLSX.utils.encode_cell({ r: rowIdx, c: 0 });
      const stateAddr = XLSX.utils.encode_cell({ r: rowIdx, c: 1 });
      const lbl = stateLabel(tank, i);
      const fillRgb = lbl === "ANOMALIA" ? "FECACA" : lbl === "DUDOSO" ? "FED7AA" : null;
      const textRgb = lbl === "ANOMALIA" ? "991B1B" : lbl === "DUDOSO" ? "9A3412" : "000000";

      if (ws[weightAddr]) {
        ws[weightAddr].s = {
          ...(fillRgb ? { fill: { fgColor: { rgb: fillRgb } } } : {}),
          font: { bold: lbl !== "OK", color: { rgb: textRgb } },
          alignment: { horizontal: "center" },
        };
      }
      if (ws[stateAddr]) {
        ws[stateAddr].s = {
          ...(fillRgb ? { fill: { fgColor: { rgb: fillRgb } } } : {}),
          font: { bold: lbl !== "OK", color: { rgb: textRgb } },
          alignment: { horizontal: "center" },
        };
      }
    });

    const sheetName = (tank.tank_id || "Estanque").slice(0, 28);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  const wbOut: string = XLSX.write(wb, { type: "base64", bookType: "xlsx" });

  // Filename prefers the actual sheet date if available
  const fnameDate = sheetDate || new Date(capturedAt).toISOString().slice(0, 10);
  const filename = `biometria_${fnameDate}.xlsx`;

  if (Platform.OS === "web") {
    const binStr = atob(wbOut);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const file = new File([blob], filename, { type: blob.type });

    // Attempt Web Share API even if canShare returns false on some browsers (iOS Safari).
    const nav = navigator as Navigator & {
      share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
      canShare?: (data: { files: File[] }) => boolean;
    };
    if (typeof nav.share === "function") {
      try {
        // Try with files first (modern API)
        await nav.share({
          files: [file],
          title: "Biometría",
          text: `Excel biométrico ${fnameDate}`,
        });
        return;
      } catch (e) {
        const err = e as Error;
        if (err.name === "AbortError") return; // user cancelled
        // share failed (likely unsupported file type on this browser) → fall back to download
        console.warn("Web Share API falló:", err.message);
      }
    }

    // Fallback: download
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

  // NATIVE (iOS / Android)
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? "";
  const path = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(path, wbOut, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Compartir no disponible en este dispositivo");
  }
  await Sharing.shareAsync(path, {
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    dialogTitle: "Compartir Excel biométrico",
    UTI: "org.openxmlformats.spreadsheetml.sheet",
  });
}
