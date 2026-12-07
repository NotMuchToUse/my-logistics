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
  branch_id: number | null;
  branch_name: string;
  total_shipments: number;
  delivered_shipments: number;
  failed_shipments: number;
  delivery_success_rate: number;
  total_cod: number;
}

export interface ShipmentsSummaryReport {
  total_shipments: number;
  delivered_shipments: number;
  in_transit_shipments: number;
  pending_shipments: number;
  returned_shipments: number;
  cancelled_shipments: number;
  delivery_success_rate: number;
  total_freight_amount: number;
  total_cod: number;
  delivered_cod_amount: number;
  daily_trend: ShipmentDailyMetric[];
  breakdown: ShipmentBreakdownRow[];
}

export interface CodDebtBranchRow {
  branch_id: number | null;
  branch_code: string;
  branch_name: string;
  pending_amount: number;
  driver_holding_amount: number;
  branch_holding_amount: number;
  remitted_amount: number;
  settled_amount: number;
}

export interface CodDebtCustomerRow {
  customer_id: number | null;
  customer_code: string;
  customer_name: string;
  shipment_count: number;
  unsettled_cod_amount: number;
  freight_amount: number;
  net_customer_payable: number;
}

export interface CodDebtReport {
  summary: {
    pending_count: number;
    pending_amount: number;
    total_cod_amount: number;
    collected_cod_amount: number;
    driver_holding_count: number;
    driver_holding_amount: number;
    branch_holding_count: number;
    branch_holding_amount: number;
    customer_payable_count: number;
    customer_payable_amount: number;
    settled_count: number;
    settled_amount: number;
  };
  by_branch: CodDebtBranchRow[];
  by_customer: CodDebtCustomerRow[];
}

export interface ReportsData {
  shipments: ShipmentsSummaryReport;
  codDebt: CodDebtReport;
}
