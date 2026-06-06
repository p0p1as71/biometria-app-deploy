export interface TankData {
  tank_id: string;
  weights: number[];
  doubtful_indices: number[];
  anomaly_indices: number[];
  mean: number;
  std: number;
  count: number;
  alerts: number;
}

export interface ProcessResponse {
  tanks: TankData[];
  sheet_date?: string | null;
}

export interface SessionSummary {
  id: string;
  created_at: string;
  sheet_date?: string | null;
  tank_ids: string[];
  sample_count: number;
  alert_count: number;
}

export interface SessionDetail {
  id: string;
  created_at: string;
  sheet_date?: string | null;
  tanks: TankData[];
  image_base64?: string | null;
  note?: string | null;
}
