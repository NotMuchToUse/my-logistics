INSERT INTO permissions (code, module, name, description)
VALUES
    ('compensation.read', 'compensation', 'Xem hồ sơ đền bù', 'Xem danh sách và chi tiết hồ sơ đền bù theo phạm vi chi nhánh.'),
    ('compensation.create', 'compensation', 'Tạo đề xuất đền bù', 'Tạo đề xuất đền bù cho vận đơn gặp sự cố.'),
    ('compensation.approve', 'compensation', 'Phê duyệt & phân bổ đền bù', 'Phê duyệt hoặc từ chối đền bù và phân bổ chi phí Công ty/Nhân viên.'),
    ('compensation.pay', 'compensation', 'Hạch toán chi trả đền bù', 'Kế toán Trung tâm xác nhận hạch toán chi trả đền bù.'),
    ('reports.read', 'reports', 'Xem báo cáo tổng hợp & công nợ COD', 'Xem báo cáo tổng hợp vận đơn và công nợ dòng tiền COD theo phạm vi chi nhánh.'),
    ('monitoring.read', 'monitoring', 'Giám sát GPS & nhật ký hệ thống', 'Xem nhật ký tọa độ GPS tài xế, audit logs và system error logs.'),
    ('system.settings.read', 'system', 'Xem cấu hình hệ thống', 'Xem danh sách tham số cấu hình hệ thống.'),
    ('system.settings.update', 'system', 'Cập nhật cấu hình hệ thống', 'Cập nhật tham số cấu hình hệ thống.')
ON DUPLICATE KEY UPDATE
    module = VALUES(module),
    name = VALUES(name),
    description = VALUES(description),
    updated_at = NOW();
INSERT IGNORE INTO role_has_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM (
    SELECT 'receptionist' AS role_code, 'compensation.read' AS permission_code
    UNION ALL SELECT 'receptionist', 'compensation.create'
    UNION ALL SELECT 'coordinator', 'compensation.read'
    UNION ALL SELECT 'coordinator', 'compensation.create'
    UNION ALL SELECT 'coordinator', 'monitoring.read'
    UNION ALL SELECT 'branch_manager', 'compensation.read'
    UNION ALL SELECT 'branch_manager', 'compensation.create'
    UNION ALL SELECT 'branch_manager', 'compensation.approve'
    UNION ALL SELECT 'branch_manager', 'reports.read'
    UNION ALL SELECT 'branch_manager', 'monitoring.read'
    UNION ALL SELECT 'branch_accountant', 'compensation.read'
    UNION ALL SELECT 'branch_accountant', 'reports.read'
    UNION ALL SELECT 'hq_accountant', 'compensation.read'
    UNION ALL SELECT 'hq_accountant', 'compensation.pay'
    UNION ALL SELECT 'hq_accountant', 'reports.read'
    UNION ALL SELECT 'board_director', 'compensation.read'
    UNION ALL SELECT 'board_director', 'reports.read'
    UNION ALL SELECT 'board_director', 'monitoring.read'
    UNION ALL SELECT 'system_admin', 'compensation.read'
    UNION ALL SELECT 'system_admin', 'compensation.create'
    UNION ALL SELECT 'system_admin', 'compensation.approve'
    UNION ALL SELECT 'system_admin', 'compensation.pay'
    UNION ALL SELECT 'system_admin', 'reports.read'
    UNION ALL SELECT 'system_admin', 'monitoring.read'
    UNION ALL SELECT 'system_admin', 'system.settings.read'
    UNION ALL SELECT 'system_admin', 'system.settings.update'
    UNION ALL SELECT 'system_dev', 'reports.read'
    UNION ALL SELECT 'system_dev', 'monitoring.read'
    UNION ALL SELECT 'system_dev', 'system.settings.read'
) AS mapping
INNER JOIN roles ON roles.code = mapping.role_code
INNER JOIN permissions ON permissions.code = mapping.permission_code;