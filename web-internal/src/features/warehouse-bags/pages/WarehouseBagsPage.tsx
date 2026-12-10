import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  LockKeyhole,
  PackagePlus,
  RefreshCw,
  ScanLine,
  UnlockKeyhole,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  addShipmentToWarehouseBag,
  createWarehouseBag,
  findShipmentForBag,
  findWarehouseBag,
  listBagWarehouses,
  listWarehouseBags,
  openWarehouseBag,
  sealWarehouseBag,
  type BagWarehouseOption,
  type WarehouseBag,
} from "../api/warehouse-bags.live-api";
import type { useWarehouseBags } from "../hooks/useWarehouseBags";

type BagLookupBy = "bag_code" | "seal_number";

function WarehouseBagsContent() {
  const activeWarehouseId = useBranchScopeStore((state) => state.activeWarehouseId);
  const [warehouses, setWarehouses] = useState<BagWarehouseOption[]>([]);
  const [bags, setBags] = useState<WarehouseBag[]>([]);
  const [selectedBag, setSelectedBag] = useState<WarehouseBag | null>(null);
  const [originWarehouseId, setOriginWarehouseId] = useState("");
  const [destinationWarehouseId, setDestinationWarehouseId] = useState("");
  const [sealNumber, setSealNumber] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [lookupBy, setLookupBy] = useState<BagLookupBy>("bag_code");
  const [lookupValue, setLookupValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [warehouseRows, bagPage] = await Promise.all([
        listBagWarehouses(),
        listWarehouseBags(activeWarehouseId ? { origin_warehouse_id: activeWarehouseId } : {}),
      ]);
      setWarehouses(warehouseRows);
      setBags(bagPage.data);
      const activeWarehouse = warehouseRows.find((warehouse) => warehouse.id === activeWarehouseId);
      const originId = activeWarehouse?.id ?? warehouseRows[0]?.id;
      if (originId) {
        setOriginWarehouseId(String(originId));
        const destination = warehouseRows.find((warehouse) => warehouse.id !== originId);
        if (destination) setDestinationWarehouseId(String(destination.id));
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không tải được dữ liệu túi hàng.");
    } finally {
      setLoading(false);
    }
  }, [activeWarehouseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateBag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const originId = Number(originWarehouseId);
    const destinationId = Number(destinationWarehouseId);
    if (!originId || !destinationId || originId === destinationId) {
      setErrorMessage("Chọn kho xuất và kho nhận khác nhau.");
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const bag = await createWarehouseBag({
        origin_warehouse_id: originId,
        destination_warehouse_id: destinationId,
        ...(sealNumber.trim() ? { seal_number: sealNumber.trim() } : {}),
      });
      setSelectedBag(bag);
      setSealNumber("");
      await loadData();
      toast.success("Đã tạo túi hàng trên hệ thống.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không tạo được túi hàng.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddShipment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBag || selectedBag.status !== "open") {
      setErrorMessage("Chọn một túi đang mở trước khi thêm vận đơn.");
      return;
    }
    const code = trackingCode.trim().toUpperCase();
    if (!code) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const shipment = await findShipmentForBag(code);
      const updated = await addShipmentToWarehouseBag(selectedBag.public_id, shipment.tracking_code);
      setSelectedBag(updated);
      setTrackingCode("");
      await loadData();
      toast.success(`Đã thêm ${shipment.tracking_code} vào túi.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thêm được vận đơn vào túi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSealBag() {
    if (!selectedBag || selectedBag.status !== "open") return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const updated = await sealWarehouseBag(selectedBag);
      setSelectedBag(updated);
      await loadData();
      toast.success("Đã niêm phong túi trên hệ thống.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không niêm phong được túi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenBag() {
    if (!selectedBag || !["sealed", "in_transit"].includes(selectedBag.status)) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const receivingWarehouseId = activeWarehouseId ?? selectedBag.destination_warehouse_id;
      const updated = await openWarehouseBag(selectedBag, receivingWarehouseId);
      setSelectedBag(updated);
      await loadData();
      toast.success("Đã mở túi và nhập kho trên hệ thống.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không mở được túi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLookupBag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lookupValue.trim()) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const bag = await findWarehouseBag({ [lookupBy]: lookupValue.trim() });
      setSelectedBag(bag);
    } catch (error) {
      setSelectedBag(null);
      setErrorMessage(error instanceof Error ? error.message : "Không tra cứu được túi.");
    } finally {
      setSaving(false);
    }
  }

  function chooseBag(publicId: string) {
    const bag = bags.find((item) => item.public_id === publicId);
    if (!bag) return;
    setSaving(true);
    void findWarehouseBag({ bag_code: bag.bag_code })
      .then(setSelectedBag)
      .catch((error: unknown) => setErrorMessage(error instanceof Error ? error.message : "Không tải được chi tiết túi."))
      .finally(() => setSaving(false));
  }

  const scopedOriginWarehouses = activeWarehouseId ? warehouses.filter((warehouse) => warehouse.id === activeWarehouseId) : warehouses;
  const originWarehouses = scopedOriginWarehouses.length > 0 ? scopedOriginWarehouses : warehouses;

  const warehouseName = (id: number) => warehouses.find((warehouse) => warehouse.id === id)?.name ?? `Kho #${id}`;

  if (loading && warehouses.length === 0) {
    return <p role="status" className="py-12 text-sm text-muted-foreground">Đang tải túi hàng và kho được phân quyền...</p>;
  }

  return (
    <section className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Đóng túi &amp; Mở túi hàng</h1>
          <p className="text-sm text-muted-foreground">Quản lý túi hàng, vận đơn, niêm phong và nhập kho đích qua hệ thống.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void loadData()} disabled={loading || saving}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />Tải lại
        </Button>
      </header>

      {errorMessage && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{errorMessage}
        </div>
      )}

      <Tabs defaultValue="closing">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="closing">Đóng túi hàng</TabsTrigger>
          <TabsTrigger value="opening">Mở túi hàng</TabsTrigger>
        </TabsList>
        <TabsContent value="closing" className="space-y-5">
          <Card>
            <CardHeader><CardTitle className="text-lg">Tạo túi hàng</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void handleCreateBag(event)}>
                <div className="space-y-2">
                  <Label htmlFor="bag-origin">Kho xuất</Label>
                  <select id="bag-origin" className="h-10 w-full rounded-md border bg-background px-3" value={originWarehouseId} onChange={(event) => { const nextOriginId = event.target.value; setOriginWarehouseId(nextOriginId); if (destinationWarehouseId === nextOriginId) { const nextDest = warehouses.find((warehouse) => String(warehouse.id) !== nextOriginId); setDestinationWarehouseId(nextDest ? String(nextDest.id) : ""); } }}>
                    {originWarehouses.map((warehouse) => <option key={warehouse.public_id} value={warehouse.id}>{warehouse.code} — {warehouse.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bag-destination">Kho nhận</Label>
                  <select id="bag-destination" className="h-10 w-full rounded-md border bg-background px-3" value={destinationWarehouseId} onChange={(event) => setDestinationWarehouseId(event.target.value)}>
                    {warehouses.filter((warehouse) => String(warehouse.id) !== originWarehouseId).map((warehouse) => <option key={warehouse.public_id} value={warehouse.id}>{warehouse.code} — {warehouse.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bag-seal-number">Số Seal (có thể để trống để hệ thống cấp)</Label>
                  <Input id="bag-seal-number" value={sealNumber} maxLength={40} onChange={(event) => setSealNumber(event.target.value)} />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={saving || !destinationWarehouseId}>
                    <PackagePlus className="mr-2 h-4 w-4" aria-hidden="true" />Tạo túi
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">Thêm vận đơn vào túi đang mở</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <select aria-label="Chọn túi đang xử lý" className="h-10 min-w-0 rounded-md border bg-background px-3" value={selectedBag?.public_id ?? ""} onChange={(event) => chooseBag(event.target.value)}>
                  <option value="">Chọn túi hàng</option>
                  {bags.filter((bag) => bag.status === "open").map((bag) => <option key={bag.public_id} value={bag.public_id}>{bag.bag_code} · {bag.seal_number}</option>)}
                </select>
              </div>
              <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(event) => void handleAddShipment(event)}>
                <div className="min-w-0 flex-1 space-y-2">
                  <Label htmlFor="bag-tracking-code">Mã vận đơn</Label>
                  <Input id="bag-tracking-code" value={trackingCode} onChange={(event) => setTrackingCode(event.target.value)} autoComplete="off" />
                </div>
                <Button type="submit" className="sm:mt-7" disabled={saving || !selectedBag || selectedBag.status !== "open" || !trackingCode.trim()}>
                  <ScanLine className="mr-2 h-4 w-4" aria-hidden="true" />Thêm vận đơn
                </Button>
              </form>
              {selectedBag && <BagDetailPanel bag={selectedBag} warehouseName={warehouseName} />}
              <Button type="button" disabled={saving || !selectedBag || selectedBag.status !== "open" || selectedBag.shipment_count < 1} onClick={() => void handleSealBag()}>
                <LockKeyhole className="mr-2 h-4 w-4" aria-hidden="true" />Niêm phong Seal
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="opening" className="space-y-5">
          <Card>
            <CardHeader><CardTitle className="text-lg">Tra cứu túi cần mở</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto]" onSubmit={(event) => void handleLookupBag(event)}>
                <select aria-label="Tra cứu theo" className="h-10 rounded-md border bg-background px-3" value={lookupBy} onChange={(event) => setLookupBy(event.target.value as BagLookupBy)}>
                  <option value="bag_code">Mã túi</option>
                  <option value="seal_number">Số Seal</option>
                </select>
                <Input aria-label="Mã túi hoặc Seal" value={lookupValue} onChange={(event) => setLookupValue(event.target.value)} />
                <Button type="submit" disabled={saving || !lookupValue.trim()}>Tra cứu túi</Button>
              </form>
              {selectedBag && <BagDetailPanel bag={selectedBag} warehouseName={warehouseName} />}
              <Button type="button" disabled={saving || !selectedBag || !["sealed", "in_transit"].includes(selectedBag.status)} onClick={() => void handleOpenBag()}>
                <UnlockKeyhole className="mr-2 h-4 w-4" aria-hidden="true" />Xác nhận mở túi
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function BagDetailPanel({ bag, warehouseName }: { bag: WarehouseBag; warehouseName: (id: number) => string }) {
  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <p>Mã túi: <strong className="font-mono">{bag.bag_code}</strong></p>
        <p>Seal: <strong className="font-mono">{bag.seal_number}</strong></p>
        <p>Trạng thái: <strong>{bag.status}</strong></p>
        <p>Vận đơn: <strong>{bag.shipment_count}</strong></p>
        <p>Kho xuất: {warehouseName(bag.origin_warehouse_id)}</p>
        <p>Kho nhận: {warehouseName(bag.destination_warehouse_id)}</p>
        <p>Khối lượng: {bag.total_weight_gram.toLocaleString("vi-VN")} g</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead><tr className="border-b text-muted-foreground"><th className="p-2">Mã vận đơn</th><th className="p-2">Trạng thái</th><th className="p-2">Kiện</th><th className="p-2">Khối lượng (g)</th><th className="p-2">Thời gian quét</th></tr></thead>
          <tbody>
            {(bag.items ?? []).map((item) => (
              <tr key={item.id} className="border-b">
                <td className="p-2 font-mono">{item.tracking_code}</td>
                <td className="p-2">{item.shipment_status}</td>
                <td className="p-2">{item.parcel_count}</td>
                <td className="p-2">{item.chargeable_weight_gram.toLocaleString("vi-VN")}</td>
                <td className="p-2">{item.scanned_in_at ?? "—"}</td>
              </tr>
            ))}
            {(!bag.items || bag.items.length === 0) && <tr><td className="p-3 text-center text-muted-foreground" colSpan={5}>Chưa có vận đơn trong túi.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function WarehouseBagsReadView(_props: { model?: ReturnType<typeof useWarehouseBags> }) {
  return <WarehouseBagsContent />;
}

export function WarehouseBagsPage() {
  return <WarehouseBagsContent />;
}
