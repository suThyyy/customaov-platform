# Cộng đồng — phạm vi MVP (C0)

Cộng đồng làm theo `docs/flow-mock/community.html`, bổ sung luật của blueprint v0.2. Owner cho tự chốt các điểm còn mở trong `GAP.md` (10/12/2026). Tài liệu này ghi các quyết định đó và contract chung cho frontend, Mock và SQL `customAOV`.

Contract kiểu dữ liệu: `base-frontend-web/src/api/communityTypes.ts`. SQL làm migration `_11` trở đi trong `customAOV`, chỉ chạy Postgres local; apply Supabase cần Owner duyệt riêng.

## Quyết định

| # | Chủ đề | Chốt |
|---|---|---|
| 1 | Ai tạo cộng đồng | Chỉ Admin và Super Admin nền tảng (Owner và Huy Hoàng chốt 11/12/2026). Mỗi tài khoản làm chủ tối đa 1 cộng đồng (COM-BR-02). |
| 2 | Tham gia | 3 chế độ: Tham gia ngay, Cần duyệt, Chỉ qua lời mời. Bỏ cờ Công khai/Riêng tư cũ. Người ngoài thấy giới thiệu, nội quy, chủ, kèo gần nhất; không thấy thành viên, bài viết, xếp hạng. |
| 3 | Yêu cầu và lời mời | Gửi, hủy yêu cầu; gửi lại sau khi bị từ chối. Mời theo tìm kiếm tài khoản; thu hồi; người được mời chấp nhận hoặc từ chối. Chấp nhận lời mời được vào cả cộng đồng "Cần duyệt". |
| 4 | Vai | Chủ, Quản trị, Thành viên. Super Admin nền tảng không có quyền riêng trong cộng đồng ở MVP. |
| 5 | Tab | Lịch kèo (mặc định, có Sắp tới / Đã đấu), Xếp hạng, Thành viên, Bảng tin. Bỏ tab Tổng quan, Nội quy riêng, Giải đấu và nút khôi phục dữ liệu mẫu. |
| 6 | Kèo | Chủ và Quản trị tạo, sửa, hủy. Thành viên đề xuất, Chủ hoặc Quản trị duyệt mới thành kèo (Owner chốt 11/12/2026, `EVENT_PROPOSAL_FLOW.md`; chưa code). Chủ phòng của kèo là thành viên bất kỳ. Thể thức Từng ván, BO3, BO5, BO7. "Lặp mỗi tuần": khi mở phòng cho kèo lặp, hệ thống tạo sẵn kèo tuần sau nếu chưa có. |
| 7 | Đăng ký | Đi / Dự bị / Hủy. Thứ tự đăng ký quyết định ai vào ván đầu: 10 người "Đi" đầu tiên, còn lại vào hàng chờ, dự bị xếp sau cùng. |
| 8 | Phòng gắn kèo | Không có bộ hẹn giờ. Từ 15 phút trước giờ hẹn, người đầu tiên bấm Vào phòng (chủ phòng của kèo, Chủ, Quản trị hoặc người đã đăng ký) mở phòng qua RPC `open_event_room` có khóa; phòng do chủ phòng của kèo làm chủ, người đã đăng ký được xếp sẵn theo thứ tự. Chủ và Quản trị mở được bất kỳ lúc nào ("Chơi ngay"). `create_room_v2` và `require_room_organizer` giữ nguyên. |
| 9 | Kết thúc kèo | Kèo xong khi phòng gắn kèo đóng. Đã đấu và Xếp hạng tính từ các ván đã xác nhận trong phòng gắn kèo; ván bị hủy không tính. |
| 10 | Bảng tin | Bài ≤2000 ký tự, bình luận ≤500. Thông báo do Chủ/Quản trị đăng, tự ghim. Bật duyệt bài thì bài của thành viên chờ duyệt. Ghim, ẩn, xóa, báo cáo (lý do ≤200), thích, xóa bình luận. Hộp "Cần xử lý" gom yêu cầu, bài chờ duyệt, bài bị báo cáo. |
| 11 | Thành viên | Danh sách có rank và đường lấy từ hồ sơ game, mâm 1–5 riêng mỗi cộng đồng do Chủ/Quản trị xếp. Chủ đặt/gỡ Quản trị, mời ra. Quản trị mời ra thành viên thường. Bỏ chuyển quyền chủ, Chủ không rời được, chỉ xóa cộng đồng (Owner chốt 11/12/2026; code còn bản cũ tới khi xong V1). |
| 12 | Thiết lập | Tên, mô tả, nội quy, chế độ tham gia, duyệt bài. Xóa cộng đồng: chỉ Chủ, gõ đúng tên để xác nhận. |
| 13 | Ngoài MVP | Đề xuất trong `DISCUSSION-02.md` (kèo "Không thành", gia hạn, cảnh báo trùng giờ, "Vắng N kèo", tự đóng phòng), ảnh cộng đồng, nhật ký hoạt động, "Xem với tư cách thành viên", thông báo đẩy, nhận quyền chủ phòng khi chủ vắng. |
| 14 | Chia sẻ kèo | Link `/communities/:id?event=:eventId` mở tab Lịch kèo và mở sẵn kèo đó. |
| 15 | Mock | Mode `mock` có ô "Xem với tư cách" trong khung dữ liệu mẫu để duyệt mọi vai; người dùng mock `suthy` đứng ở vai Minh Anh của mock. Không có ở mode `supabase`. |
| 16 | Nhánh của Huy Hoàng | Không sửa `feat/community_mock_UI`. Nhánh này thay `Communities`; trang `CommunityLab` sẽ xung đột ở `App.tsx`, cần Owner và Huy Hoàng chọn khi merge. |

## RPC

Mọi lệnh đi qua một RPC có phiên bản và `command_id` để chống bấm hai lần, như Phòng.

| RPC | Ai gọi | Trả về |
|---|---|---|
| `list_communities()` | Mọi người | `CommunitySummary[]`; khách nhận `my_*` rỗng |
| `read_community(p_community_id uuid)` | Mọi người | `CommunitySnapshot`; người ngoài chỉ có kèo sắp tới gần nhất, không có thành viên, bài, buổi đã đấu |
| `create_community(p_command_id uuid, p_settings jsonb)` | Admin, Super Admin nền tảng | id cộng đồng |
| `command_community(p_community_id uuid, p_expected_version int, p_command_id uuid, p_action jsonb)` | Theo từng `CommunityAction` | `void`; sai phiên bản trả lỗi `stale_version` |
| `search_invitable_users(p_community_id uuid, p_query text)` | Chủ, Quản trị | `CommunityPerson[]`, tối đa 10, bỏ người đã là thành viên |
| `open_event_room(p_event_id uuid, p_command_id uuid)` | Như quyết định 8 | id phòng; gọi lại khi phòng đã mở trả về phòng cũ |

Lỗi trả mã ngắn (`not_member`, `not_manager`, `not_owner`, `already_owner`, `join_mode`, `stale_version`, `too_early`, `invalid_input`...) để frontend dịch sang tiếng Việt.
