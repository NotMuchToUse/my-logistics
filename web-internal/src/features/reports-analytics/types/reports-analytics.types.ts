export interface ReportsFilters {
  from_date: string;
  to_date: string;
  branch_id?: number;
  service_id?: number;
}

export interface ShipmentDailyMetric {
  date: string;
  total_shipments: number;
  delivered_shipments: number;
  delivery_success_rate: number;
}

export interface ShipmentBreakdownRow {
  branch_id: number;
  branch_name: string;
  service_id: number;
  service_name: string;
  total_shipments: number;
  delivered_shipments: number;
  failed_shipments: number;
  delivery_success_rate: number;
  total_cod: number;
  outstanding_cod: number;
}

export interface ShipmentsSummaryReport {
  total_shipments: number;
  delivered_shipments: number;
  delivery_success_rate: number;
  total_cod: number;
  outstanding_cod: number;
  daily_trend: ShipmentDailyMetric[];
  breakdown: ShipmentBreakdownRow[];
}

export interface CodDebtRow {
  shipment_code: string;
  branch_id: number;
  branch_name: string;
  service_id: number;
  service_name: string;
  recipient_name: string;
  cod_amount: number;
  collected_cod: number;
  outstanding_cod: number;
  status: "pending" | "partial" | "collected";
  due_date: string;
}

export interface CodDebtReport {
  total_cod: number;
  collected_cod: number;
  outstanding_cod: number;
  rows: CodDebtRow[];
}

export interface ReportsData {
  shipments: ShipmentsSummaryReport;
  codDebt: CodDebtReport;
}
