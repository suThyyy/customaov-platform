# Ảnh tướng cho Quick Pick và OBS

Vite đóng gói ảnh từ thư mục này và `asset/skins`. Commit cả ảnh và `names.json` cùng dữ liệu nguồn. Build và OBS không tải ảnh từ Garena.

Chạy tại `base-frontend-web` với Node và bộ công cụ libwebp (`cwebp`, `gif2webp`).

- `npm run assets:heroes` tải các file còn thiếu và cập nhật tên skin.
- `npm run assets:heroes -- --force` tải lại toàn bộ ảnh do script quản lý. Để đổi một ảnh, chỉ cần bỏ file WebP tương ứng rồi chạy lệnh thường.
- `npm test -- src/presentation/roomV3.test.tsx src/broadcast/v2/lineup/heroArt.test.ts` kiểm tra ánh xạ ID, tên hiển thị và ảnh.

Khi thêm tướng, cập nhật danh mục `src/game-data/heroes.json` và URL `heroes/<id>.webp` trong `game-data/images.json`. Chọn một tranh từ trang tướng Garena, thêm `{ "name": "...", "url": "..." }` theo ID vào `game-data/hero-skins.json`. Dùng `null` cho tên nếu là tranh mặc định. Chạy script và kiểm tra khung hình trên OBS.

Các tranh đã căn mặt trong `asset/skins` được ưu tiên qua `SKIN_BY_HERO_KEY` ở `src/broadcast/v2/lineup/heroArt.ts`. Không tải lại những tranh này. Hai dạng Flowborn dùng chung tranh và có chân dung riêng.
