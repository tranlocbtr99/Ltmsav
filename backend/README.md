# LTMsav Backend (Cloudflare Workers + D1)

Kiến trúc tự chủ tài khoản & sao lưu Cloud theo mẫu **HyperTheme Việt Nam** — **không phụ thuộc Google/Firebase**.

## Triển khai 1 lần (miễn phí trên Cloudflare Free Tier)
```bash
cd backend
npx wrangler d1 create ltmsav_db
# Dán database_id vào wrangler.jsonc
npx wrangler d1 execute ltmsav_db --remote --file=./schema.sql
npx wrangler secret put ADMIN_SECRET
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy
```

## Chính sách Sao lưu 1-Latest-Backup
Bảng `user_backups` đặt `user_id` làm `PRIMARY KEY` và dùng `INSERT ... ON CONFLICT(user_id) DO UPDATE`.
Mỗi khi người dùng sao lưu bản mới, **bản cũ tự động bị ghi đè/xóa**, tránh tốn dung lượng D1.
App hỗ trợ **mã hóa E2E AES-GCM-256** phía client trước khi upload.

## Giao diện Web tích hợp sẵn
- `/` — Cổng tài khoản người dùng (đăng ký, đăng nhập, sửa hồ sơ, tải/xóa bản sao lưu Cloud).
- `/admin` — Bảng điều khiển quản trị viên (bảo vệ bằng `X-Admin-Key` = `ADMIN_SECRET`).
