# KHA-58 — Báo cáo kiểm thử QA

## Cập nhật sau cleanup tích hợp API thật

Phần QA bên dưới là snapshot lịch sử trước cleanup; các cờ/chế độ Mock và test fixture được mô tả ở đó không còn đại diện cho code hiện tại.

- `.env` và `.env.example` đặt `VITE_USE_MOCK=false`; ứng dụng không còn nhánh Mock/fallback.
- Hiện trạng xác minh: `pnpm test` PASS 20/20; `pnpm build` PASS; `git diff --check` PASS.
- Mock fixtures, mock API và mock-only tests đã được gỡ. Các từ “fixture” còn trong test branch chỉ mô tả dữ liệu giả lập của HTTP test server để kiểm tra lỗi/không fallback.
- Test build không xác nhận API/DB thật hoạt động. Lịch sử vận đơn đầy đủ vẫn chưa có route customer backend; UI chỉ dùng lịch sử pickup request.

Ngày thực hiện: 01/12/2026
Checkpoint trước kiểm thử: **In Progress, 40%**
Phạm vi: kiểm chứng code KHA-58 hiện có; chỉ bổ sung test harness. Không sửa nghiệp vụ, Backend, Schema, Contract hoặc `.env`.

## A. Tóm tắt

- Môi trường: Node v26.10.0, npm 11.19.1, Edge 158.0.4370.45; `web-customer/.env` vẫn cấu hình API base `http://localhost:8000` và `VITE_USE_MOCK=true`. Build được chạy với biến môi trường chỉ trong process.
- Automated suite: **59 PASS, 0 FAIL, 0 skipped** (`npm.cmd test`). So với checkpoint 51/51: thêm kiểm thử tracking concurrency 1/4/5/10/20 mã (5 subtests), validation schema tracking, và HTTP 429 không fallback Mock.
- QA case totals (excluding build/static): **59 PASS, 0 FAIL, 2 BLOCKED** (Real API and Database), **54 NOT RUN** (responsive).
- Static/build: lint PASS; TypeScript PASS; build Mock PASS; build Real PASS; `git diff --check` PASS.
- Browser responsive: mục tiêu 54 tổ hợp; **54 NOT RUN**. CDP browser endpoint phản hồi nhưng Edge không trả lời lệnh `Page.enable` trên target; chạy headless `--dump-dom` cũng không xuất DOM trước khi dừng. Không có screenshot hợp lệ từ lượt này. Không suy diễn kết quả từ build/test sang browser.
- Real API/Database: **BLOCKED**. Không có `server-php/.env`, thông tin DB test hoặc quyết định Contract cần thiết. Theo yêu cầu, không thử lại Backend đã biết thiếu `DB_DATABASE`.
- Kết luận: các test tự động trong phạm vi hiện có đạt; chưa đủ bằng chứng để xác nhận UI responsive đầy đủ hoặc sẵn sàng nghiệm thu với Backend thật. Giữ nguyên **In Progress, 40%**.

## B. Ma trận test case

| ID | Feature / Use case | Mode | Scenario và kết quả mong đợi | Kết quả / trạng thái | Bằng chứng |
|---|---|---|---|---|---|
| T01 | Tracking UC-039 | Unit/HTTP harness | Danh sách nhiều mã; dedupe, thứ tự, lỗi riêng từng mã; không quá 4 request đồng thời | PASS | `npm.cmd test`, `tracking.api.test.mjs` |
| T02 | Tracking UC-039 | HTTP harness | Search chồng lấn dùng chung queue tối đa 4 | PASS | `npm.cmd test`, test `overlapping searches...` |
| T03 | Tracking UC-039 | HTTP harness | Batch 1, 4, 5, 10, 20 mã; queue thoát, slot được giải phóng | PASS, 5 subtests | `npm.cmd test`, test `tracking request queue...` |
| T04 | Tracking UC-039 | Unit | Input rỗng, mã lỗi định dạng, khoảng trắng, mã trùng, 20 mã | PASS | `npm.cmd test`, test schema tracking |
| T05 | Tracking UC-039 | Mock | Fixture hợp lệ và mã không tìm thấy độc lập | PASS | `npm.cmd test`, test Mock tracking |
| T06 | Branch locator UC-040 | HTTP harness | Directory hợp lệ, payload không hợp lệ, HTTP 500, 429, network error, timeout; retry sau lỗi 500; không fallback fixture | PASS | `npm.cmd test`, `branch-locator.api.test.mjs` |
| T07 | Branch locator UC-040 | Mock | Fixture directory có dữ liệu địa lý | PASS | `npm.cmd test` |
| T08 | Pickup create/cancel | Unit/HTTP harness | Validation; owner; trạng thái pending; version conflict; duplicate cancel; giữ idempotency key/payload khi retry | PASS theo harness | `npm.cmd test`, pickup/idempotency tests; không phải DB E2E |
| T09 | Rate calculator | Unit/Mock | Validation, cân nặng/đơn vị, divisor theo service/effective date, tóm tắt kết quả | PASS theo suite hiện có | `npm.cmd test`, `rate-calculator.mock.test.mjs`; không xác nhận giá Backend |
| T10 | Auth/session/ownership | Unit/HTTP interception | Login success/401; register thiếu consent; hết hạn token xóa session; legacy admin bị chặn; shipment ownership/cancel rules | PASS theo harness | `npm.cmd test`, auth HTTP/static tests; không xác nhận Backend thật |
| T11 | PII public tracking | Static source test | Summary component không tham chiếu tên người gửi/nhận; chỉ dùng phone masked | PASS (kiểm tra source) | Test `public tracking summary...` trong `auth-mock.test.mjs` |
| T12 | Real API error handling | HTTP interception | Branch API lỗi 500/429/network/timeout được đưa lên caller, không trả Mock fixture | PASS theo harness | `branch-locator.api.test.mjs`; là server test cục bộ |
| T13 | Real API + DB | Real API / Database Integration | Request thật, CORS, auth/ownership và đọc/ghi trên DB test được duyệt | BLOCKED | Thiếu backend env/DB test/schema và Contract/DTO cần Leader chốt |
| T14 | Responsive/browser | Browser E2E | 9 route × 3 viewport × 2 mode | NOT RUN: 54/54 | Edge/CDP không trả lời Page domain; không có ảnh/DOM evidence |

## C. Regression và lệnh kiểm tra

| Lệnh | Exit | Kết quả |
|---|---:|---|
| `npm.cmd test` | 0 | 59 pass, 0 fail, 0 skipped |
| `npm.cmd run lint` | 0 | PASS, không cảnh báo sau khi chỉnh harness |
| `npx.cmd tsc -b --pretty false` | 0 | PASS |
| `$env:VITE_USE_MOCK='true'; npm.cmd run build` | 0 | PASS |
| `$env:VITE_USE_MOCK='false'; npm.cmd run build` | 0 | PASS; không chứng minh API hoạt động |
| `git diff --check` | 0 | PASS |
| Edge CDP `Page.enable` và headless `--dump-dom` | Không có kết quả kiểm thử | Browser matrix không thực thi được; 54 NOT RUN |

Không cộng gộp số suite với số responsive case. 51/51 là checkpoint trước; kết quả lần này là 59/59 sau khi thêm 8 test case tính theo Node test runner.

## D. Bug / vấn đề ghi nhận

1. **QA-ENV-01 — Browser automation không chạy được (môi trường, chưa kết luận lỗi sản phẩm).** Edge CDP browser endpoint và `Target.attachToTarget` phản hồi, nhưng target không phản hồi Page/Runtime; headless `--dump-dom` không xuất DOM. Severity: Blocker cho bằng chứng responsive, không phải bug ứng dụng. Cần browser automation khả dụng để chạy lại ma trận và chụp ảnh.
2. **KHA-19 — PII trong response public tracking cần xác minh/sửa phía Backend.** Checkpoint trước ghi nhận response API có trường tên; lượt này không gọi lại API thật. Frontend source test xác nhận summary không render tên, nhưng điều đó không xác nhận payload Backend an toàn. Severity cần KHA-19 phân loại theo chính sách PII; trạng thái hiện tại BLOCKED/chưa tái xác minh.
3. Không phát hiện test tự động thất bại. Không thể kết luận không có lỗi giao diện/nghiệp vụ ở browser vì ma trận không chạy.

## E. Responsive matrix — 54 tổ hợp

Các trang protected dưới đây cần được kiểm tra cả guest redirect lẫn nội dung sau đăng nhập; lượt này không xác nhận nội dung responsive do browser automation không hoạt động. Mỗi ô là một tổ hợp mode/viewport và đều **NOT RUN**.

| Route | 375 Mock | 768 Mock | 1280 Mock | 375 Real | 768 Real | 1280 Real |
|---|---|---|---|---|---|---|
| `/` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/tracking` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/branches` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/rate-calculator` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/login` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/register` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/customer/address-book` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/customer/pickup-create` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |
| `/customer/shipments` | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN | NOT RUN |

Screenshots: chưa có ảnh nào được xác nhận là capture thành công; không đính kèm ảnh rỗng hoặc ảnh từ phiên cũ.

## F. Security results

| Chủ đề | Kết quả | Phạm vi |
|---|---|---|
| PII | PASS ở kiểm tra source UI; BLOCKED ở response Backend thật | Không render sender/recipient name trong summary không chứng minh payload an toàn |
| Ownership | PASS ở unit/harness cho request owner khác trả not found; BLOCKED với DB/API thật | Không kiểm tra bằng hai tài khoản thật |
| ProtectedRoute | PASS theo source/Mock tests hiện có; browser matrix NOT RUN | Không có lượt browser mới xác nhận guest redirect/layout |
| Session | PASS theo HTTP interception: 401 xóa session; static test chặn legacy admin | Không xác nhận session Backend/refresh thật |
| Idempotency/double submit | PASS theo HTTP harness về giữ key và payload qua retry; NOT RUN cho double-click browser và DB exactly-once | Không chứng minh uniqueness transaction ở DB |
| Optimistic locking | PASS theo Mock/unit test version conflict; BLOCKED với Backend | Contract/version persistence chưa được duyệt |
| Không fallback Mock | PASS theo branch harness/source check; các Real API khác chỉ theo test hiện có | Không có Backend thật để kiểm chứng mọi endpoint |

Incidents 01 áp dụng cho PII/session/ownership; Incident 02 cho queue và danh sách; Incident 03 cho retry/idempotency/form. Incident 04 không phát sinh thay đổi kho/COD/bàn giao trong lượt QA này; test cancel/pickup chỉ kiểm tra trạng thái giả lập đã có.

## G. Bằng chứng bổ sung

- Test mới: `src/features/tracking/tests/tracking.api.test.mjs` (batch queue và schema edge cases), `src/features/branch-locator/tests/branch-locator.api.test.mjs` (429 no-fallback).
- `web-customer/.env` không bị sửa; biến build đặt theo process. Không thay đổi Backend, DB, Schema, Contract, AGENTS hoặc dependency.
- Browser: Edge `158.0.4370.45`; CDP target không trả lời lệnh Page. Không có screenshots/log console của UI để đánh giá trong lượt này.

## H. Blockers

- **KHA-5 / Database test:** cần môi trường DB test được cấp, biến cấu hình hợp lệ và schema đã được phê duyệt. Không tự tạo DB, đoán credentials hoặc chạy seed.
- **KHA-19 / Backend & Contract:** cần quyết định Leader về DTO/endpoint branch, rate, pickup/cancel, customer shipments/detail/timeline, address `public_id`, auth/logout và PII tracking; cần xử lý mâu thuẫn tài liệu đã nêu trong checkpoint trước.
- **Backend bootstrap/CORS:** checkpoint đã ghi `DB_DATABASE is not configured` và Auth routes tạo PDO trước dispatch/CORS. Không lặp request lượt này theo yêu cầu không chạy lại blocker đã biết.
- **Browser QA:** cần browser/automation target trả lời Page/Runtime để thực hiện responsive matrix và chụp screenshot.

## I. Khuyến nghị tiếp theo

1. Gỡ KHA-5 và KHA-19: cung cấp DB test/schema/Contract đã duyệt, giải quyết DTO và PII phía Backend.
2. Khôi phục browser automation khả dụng; chạy lại đủ 54 tổ hợp, gồm protected route ở trạng thái guest và signed-in, lưu screenshot/error/network evidence.
3. Sau khi có Backend test, chạy API/DB integration thật cho auth, ownership, idempotency, version conflict, branch/rate/pickup/history/address; không coi HTTP interception là nghiệm thu.
4. Sửa các bug đã được xác minh rồi chạy lại suite đầy đủ. Chỉ nâng checkpoint khi có đầy đủ tiêu chí và bằng chứng nghiệm thu.

**Trạng thái KHA-58 sau lượt QA: In Progress, 40%.** Không cập nhật Linear; không commit/push/merge.