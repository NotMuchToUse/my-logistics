import { useId, useState } from "react";
import { AlertTriangle, Settings2, ShieldAlert } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AuditLogsTab } from "../components/AuditLogsTab.tsx";
import { SystemErrorLogsTab } from "../components/SystemErrorLogsTab.tsx";
import { SystemSettingsTab } from "../components/SystemSettingsTab.tsx";
import { useSystemLogsSettings } from "../hooks/useSystemLogsSettings.ts";
import type { DemoSystemTab } from "../types/system-logs-settings.types.ts";

type Controller = ReturnType<typeof useSystemLogsSettings>;

function DemoTabs({ controller }: { controller: Controller }) {
  const [activeTab, setActiveTab] = useState<DemoSystemTab>(
    controller.canReadLogs ? "audit-logs" : "system-settings",
  );

  function selectTab(value: string) {
    if ((value === "audit-logs" || value === "error-logs") && controller.canReadLogs) {
      setActiveTab(value);
    } else if (value === "system-settings" && controller.canReadSettings) {
      setActiveTab(value);
    }
  }

  return (
    <Tabs value={activeTab} onValueChange={selectTab} className="min-w-0">
      <div className="max-w-full overflow-x-auto">
        <TabsList aria-label="Nhật ký và cấu hình hệ thống" className="w-max">
          {controller.canReadLogs && (
            <>
              <TabsTrigger value="audit-logs">Nhật ký kiểm toán</TabsTrigger>
              <TabsTrigger value="error-logs">Nhật ký lỗi kỹ thuật</TabsTrigger>
            </>
          )}
          {controller.canReadSettings && (
            <TabsTrigger value="system-settings">Cấu hình tham số</TabsTrigger>
          )}
        </TabsList>
      </div>
      {controller.canReadLogs && (
        <>
          <TabsContent value="audit-logs" className="min-w-0 pt-4">
            <AuditLogsTab controller={controller} />
          </TabsContent>
          <TabsContent value="error-logs" className="min-w-0 pt-4">
            <SystemErrorLogsTab controller={controller} />
          </TabsContent>
        </>
      )}
      {controller.canReadSettings && (
        <TabsContent value="system-settings" className="min-w-0 pt-4">
          <SystemSettingsTab controller={controller} />
        </TabsContent>
      )}
    </Tabs>
  );
}

export function SystemLogsSettingsPage() {
  const controller = useSystemLogsSettings();
  const scopeId = useId();
  const [scopeError, setScopeError] = useState<{ owner: Controller["refreshAudit"]; text: string } | null>(null);
  const hasAccess = controller.canReadLogs || controller.canReadSettings;

  function changeScope(value: string) {
    if (value !== "demo-scope-a" && value !== "demo-scope-b") {
      setScopeError({ owner: controller.refreshAudit, text: "Phạm vi Demo không hợp lệ." });
      return;
    }
    const result = controller.setDemoScope(value);
    setScopeError(result.status === "success"
      ? null
      : { owner: controller.refreshAudit, text: "Không thể đổi phạm vi Demo. Phiên có thể không còn khả dụng." });
  }

  return (
    <main className="min-w-0 space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <Settings2 aria-hidden="true" className="h-6 w-6 shrink-0" />
          <h1 className="text-2xl font-semibold tracking-tight">Nhật ký và cấu hình hệ thống</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Tra cứu nhật ký kiểm toán, lỗi kỹ thuật và quản lý tham số hệ thống.
        </p>
      </header>

      {!controller.isDemoMode ? (
        <div role="status" className="rounded-lg border bg-muted/40 p-4 text-sm">
          Chế độ dữ liệu thật chưa được hỗ trợ.
        </div>
      ) : controller.contextStatus !== "ready" ? (
        <div role="status" className="rounded-lg border bg-muted/40 p-4 text-sm">
          Phiên Demo chưa sẵn sàng hoặc không khả dụng.
        </div>
      ) : !hasAccess ? (
        <div role="alert" className="flex items-start gap-2 rounded-lg border p-4 text-sm">
          <ShieldAlert aria-hidden="true" className="h-5 w-5 shrink-0" />
          <p>Truy cập bị từ chối. Bạn không có quyền xem nhật ký hoặc cấu hình hệ thống.</p>
        </div>
      ) : (
        <>
          <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">DEMO — Dữ liệu và phạm vi giả lập, không phản ánh dữ liệu hoặc quyền truy cập thực tế.</p>
                <p>Thay đổi cấu hình chỉ lưu trong bộ nhớ và sẽ được đặt lại khi phiên Demo thay đổi hoặc tải lại trang.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={scopeId} className="font-medium">Phạm vi Demo</label>
              <select
                id={scopeId}
                value={controller.demoScopeId ?? ""}
                onChange={(event) => changeScope(event.target.value)}
                className="h-10 max-w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="demo-scope-a">Phạm vi Demo A</option>
                <option value="demo-scope-b">Phạm vi Demo B</option>
              </select>
            </div>
            {scopeError?.owner === controller.refreshAudit && <p role="alert">{scopeError.text}</p>}
          </div>
          <DemoTabs
            key={`${controller.canReadLogs}-${controller.canReadSettings}-${controller.demoScopeId}`}
            controller={controller}
          />
        </>
      )}
    </main>
  );
}
