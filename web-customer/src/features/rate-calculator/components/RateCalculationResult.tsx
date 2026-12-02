import { AlertCircle, LoaderCircle, Weight } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatVndCurrency, formatWeight } from "@/core/utils/formatters";
import type { useRateCalculator } from "../hooks/useRateCalculator";
import type { RateCalculationResult as RateCalculationData } from "../types/rate-calculator.types";

interface RateCalculationResultProps {
  calculator: ReturnType<typeof useRateCalculator>;
}

function WeightMetric({
  label,
  value,
  isAvailable,
}: {
  label: string;
  value: string;
  isAvailable: boolean;
}) {
  return (
    <div className="space-y-2 rounded-md border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={`tabular-nums font-semibold ${
          isAvailable ? "text-foreground" : "text-muted-foreground"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function FeeItems({ title, items }: {
  title: string;
  items: Array<{ id: number; name: string; fee_amount: number | string }>;
}) {
  return (
    <section className="space-y-2">
      <h4 className="text-sm font-medium">{title}</h4>
      {items.length > 0 ? (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2">
              <span
                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground"
                aria-hidden="true"
              />
              <span className="flex-1">{item.name}</span>
              <span className="tabular-nums">
                {formatVndCurrency(Number(item.fee_amount))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Không phát sinh khoản phí này.
        </p>
      )}
    </section>
  );
}

function RateMetadata({
  data,
}: {
  data: RateCalculationData;
}) {
  const metadata = [
    { label: "Dịch vụ vận chuyển", value: data.service.name },
    { label: "Khu vực cước", value: data.zone_type },
    { label: "Thời gian giao dự kiến", value: `${data.estimated_delivery_hours} giờ` },
    { label: "Số kiện", value: String(data.parcel_count) },
  ];

  return (
    <details className="rounded-md border px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        Thông tin báo giá
      </summary>
      <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        {metadata.map((item) => (
          <div key={item.label} className="space-y-1">
            <dt className="text-muted-foreground">{item.label}</dt>
            <dd className="font-medium tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function SuccessResult({
  calculator,
  data,
}: {
  calculator: ReturnType<typeof useRateCalculator>;
  data: RateCalculationData;
}) {
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <Weight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Thông tin trọng lượng
        </h3>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <WeightMetric
            label="Trọng lượng thực tế"
            value={formatWeight(calculator.result!.weightSummary.actualWeightGram)}
            isAvailable
          />
          <WeightMetric
            label="Trọng lượng quy đổi"
            value={formatWeight(calculator.result!.weightSummary.volumetricWeightGram)}
            isAvailable
          />
          <WeightMetric
            label="Trọng lượng tính cước"
            value={formatWeight(calculator.result!.weightSummary.chargeableWeightGram)}
            isAvailable
          />
        </dl>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Chi tiết cước phí</h3>
        <Table className="min-w-[28rem]">
          <TableCaption>
            Cước phí do hệ thống tính từ bảng giá hiện hành.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Khoản phí</TableHead>
              <TableHead className="whitespace-nowrap text-right">
                Số tiền
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Cước vận chuyển chính</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {formatVndCurrency(Number(data.base_freight_amount))}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Tổng phụ phí</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {formatVndCurrency(Number(data.surcharge_amount))}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>
                Tổng phí dịch vụ giá trị gia tăng
              </TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {formatVndCurrency(Number(data.vas_amount))}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Thuế VAT</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {formatVndCurrency(Number(data.vat_amount))}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FeeItems title="Danh sách phụ phí" items={data.surcharge_items} />
          <FeeItems
            title="Danh sách dịch vụ giá trị gia tăng"
            items={data.vas_items}
          />
        </div>
      </section>

      <section
        className="rounded-lg bg-primary p-5 text-primary-foreground sm:p-6"
        aria-label="Tổng cước vận chuyển"
      >
        <p className="text-sm font-medium text-primary-foreground/80">
          Tổng cước vận chuyển
        </p>
        <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">
          {formatVndCurrency(Number(data.total_freight_amount))}
        </p>
      </section>

      <RateMetadata data={data} />
    </div>
  );
}

export function RateCalculationResult({
  calculator,
}: RateCalculationResultProps) {
  const result = calculator.result;

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-xl sm:text-2xl">
          Chi tiết cước phí vận chuyển
        </CardTitle>
        <CardDescription>
          Kết quả và các khoản phí được trả về từ dữ liệu tính cước.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {calculator.isCalculating ? (
          <div
            className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground"
            role="status"
          >
            <LoaderCircle
              className="h-6 w-6 animate-spin"
              aria-hidden="true"
            />
            Đang xử lý tính cước...
          </div>
        ) : calculator.error ? (
          <EmptyState
            title="Chưa thể hiển thị kết quả"
            description="Thông báo lỗi chi tiết đã được hiển thị ở phần biểu mẫu."
            icon={AlertCircle}
          />
        ) : result ? (
          <SuccessResult
            calculator={calculator}
            data={result.response.data}
          />
        ) : (
          <EmptyState
            title="Chưa có kết quả tính cước"
            description="Nhập thông tin kiện hàng và chọn Tính cước vận chuyển để nhận báo giá từ hệ thống."
            icon={Weight}
          />
        )}
      </CardContent>
    </Card>
  );
}
