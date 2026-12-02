# CLAUDE.md — cloudlab-apps

## Project
Landing site giới thiệu 2 iOS app: Cloud Music và VideoXpert.
Next.js App Router + Tailwind CSS. Static export (`out/`), served by a Cloudflare Worker
on cloudlab.one. Deploy: merge vào `main` → GitHub Actions tự deploy. Chi tiết trong DEPLOY.md.

## Routes
/ → homepage (app showcase, ngắn gọn)
/apps/cloud-music → detail landing page
/apps/videoxpert → detail landing page
/about → giới thiệu + form liên hệ (components/about/ContactForm.tsx)
/api/apps, /api/contact, /api/health, /media/* → Worker (worker/index.ts)

## Data
- Content của các trang nằm trong lib/*.ts (apps, about, faq, privacy…) — không có CMS.
- /api/apps đọc D1 `cloudlab-web-db`, seed bằng migrations/. Đổi data app → thêm migration mới,
  không sửa migration đã apply.
- /media/* đọc R2 `cloudlab-web-assets`. Thêm/sửa ảnh → chạy `npm run cf:upload-media`.
- Form liên hệ lưu vào D1 `contact_messages` và gửi email về admin@cloudlab.one.

## Worker
- Code: worker/index.ts, config: wrangler.jsonc
- Đổi wrangler.jsonc → chạy `npm run cf:types`, rồi `npm run cf:typecheck`.
- Không dùng thư viện ngoài trong Worker nếu Web API có sẵn đủ dùng.

## Styling
- Design tokens trong tailwind.config.ts và globals.css
- Không dùng UI library (shadcn, MUI, etc.)
- Font: DM Serif Display (display) + DM Sans (body) via next/font/google
- Accent colors: Cloud Music = #7B6EE8 / VideoXpert = #E8855A

## Components
- components/home/ → chỉ dùng ở homepage
- components/app-detail/ → shared giữa 2 detail page
- components/ui/ → primitives, không có page logic
- Không tạo component mới nếu có thể reuse cái có sẵn

## Images
- public/apps/cloud-music/ và public/apps/videoxpert/
- Luôn dùng next/image, không dùng <img>

## Quy tắc chung
- MVP-first, không over-engineer
- Không thêm dependency mới nếu CSS thuần đủ dùng
- Không dùng 'any' trong TypeScript
