import { describe, expect, it } from "vitest";
import {
  calculateLoadSummary,
  validateScannedItem,
} from "../api/warehouse-outbound-linehaul.api";
import { mawbNumberSchema } from "../schemas/warehouse-outbound-linehaul.schema";
import type {
  OutboundLinehaulDataset,
  OutboundScannedItem,
} from "../types/warehouse-outbound-linehaul.types";

const dataset: OutboundLinehaulDataset = {
  warehouses: [
    { id: 1, code: "WH-CT", name: "Kho Cần Thơ" },
    { id: 2, code: "WH-HCM", name: "Kho TP.HCM" },
    { id: 3, code: "WH-DN", name: "Kho Đà Nẵng" },
  ],
  vehicles: [],
  partners: [],
  shipments: [{
    tracking_code: "VS26112300002",
    status: "in_warehouse",
    current_warehouse_id: 1,
    destination_branch_id: 20,
    chargeable_weight_gram: 800,
  }],
  sealed_bags: [{
    seal_number: "SEAL-CT-001",
    origin_warehouse_id: 1,
    destination_warehouse_id: 2,
    chargeable_weight_gram: 850000,
    is_sealed: true,
  }],
  routing_rules: [{
    origin_warehouse_id: 1,
    destination_branch_id: 20,
    next_hop_warehouse_id: 2,
    is_active: 1,
  }],
};

describe("warehouse outbound linehaul", () => {
  it("recognizes expected routes and flags route mismatches", () => {
    const valid = validateScannedItem("VS26112300002", 1, 2, dataset);
    const wrong = validateScannedItem("VS26112300002", 1, 3, dataset);

    expect(valid.is_wrong_route).toBe(false);
    expect(valid.expected_next_hop_warehouse_id).toBe(2);
    expect(wrong.is_wrong_route).toBe(true);
  });

  it("accepts sealed bags only from their origin warehouse", () => {
    const bag = validateScannedItem("SEAL-CT-001", 1, 2, dataset);

    expect(bag.item_type).toBe("sealed_bag");
    expect(bag.is_wrong_route).toBe(false);
    expect(() => validateScannedItem("SEAL-CT-001", 2, 1, dataset)).toThrow(
      "Túi Seal không thuộc kho xuất hiện tại.",
    );
  });

  it("calculates vehicle load and prevents overloading", () => {
    const items: OutboundScannedItem[] = [
      {
        item_key: "shipment:VS26112300002",
        item_type: "shipment",
        code: "VS26112300002",
        status: "in_warehouse",
        chargeable_weight_gram: 800,
        expected_next_hop_warehouse_id: 2,
        is_wrong_route: false,
        scanned_at: "2026-11-28T00:00:00.000Z",
      },
      {
        item_key: "sealed_bag:SEAL-CT-001",
        item_type: "sealed_bag",
        code: "SEAL-CT-001",
        status: "sealed",
        chargeable_weight_gram: 850000,
        expected_next_hop_warehouse_id: 2,
        is_wrong_route: false,
        scanned_at: "2026-11-28T00:00:00.000Z",
      },
    ];

    expect(calculateLoadSummary(items, "800.00")).toMatchObject({
      total_weight_gram: 850800,
      max_payload_gram: 800000,
      is_overloaded: true,
    });
  });

  it("validates the MAWB number format", () => {
    expect(mawbNumberSchema.safeParse("738-12345678").success).toBe(true);
    expect(mawbNumberSchema.safeParse("738 12345678").success).toBe(false);
  });
});
