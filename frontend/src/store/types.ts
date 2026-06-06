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
}

export interface SessionSummary {
  id: string;
  created_at: string;
  tank_ids: string[];
  sample_count: number;
  alert_count: number;
}

export interface SessionDetail {
  id: string;
  created_at: string;
  tanks: TankData[];
  image_base64?: string | null;
  note?: string | null;
}
