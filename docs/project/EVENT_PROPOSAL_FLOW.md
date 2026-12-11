# Đề xuất kèo trong cộng đồng, và bỏ chuyển quyền chủ

Cập nhật: 11/12/2026 · Đặc tả cho task V1, V2, V3 trong `TASKS.md`. V1 (mục 7) đã xong.

**Tóm tắt:** Thành viên thường không tạo kèo trực tiếp mà gửi đề xuất. Chủ hoặc Quản trị cộng đồng duyệt, có thể sửa trước khi duyệt. Duyệt xong mới thành kèo trên Lịch kèo; chưa duyệt thì không ai khác thấy và không đăng ký được.

## 1. Căn cứ

**Owner chốt 11/12/2026**

- Kèo phải do người có quyền tạo hoặc duyệt trước. User có thêm quyền đề xuất kèo.
- Bỏ chuyển quyền chủ cộng đồng. Điều này thay dòng "Ownership lifecycle" trong blueprint v0.2 (đang ghi là có chuyển Owner).

**Nơi khác làm thế nào**

| Nguồn | Cách làm | Áp dụng |
|---|---|---|
| [DownToMeet](https://help.downtomeet.com/?p=3060) | Thành viên đề xuất; người tổ chức duyệt, sửa hoặc xóa; duyệt xong người đề xuất thành host mặc định | Lấy nguyên mô hình |
| [Ready Education](https://helpcenter.readyeducation.com/allowing-non-officers-to-submit-events) | Đề xuất chỉ cần vài trường, lưu nháp tới khi được duyệt | Form ngắn, chưa duyệt thì chưa hiện |
| [Discord](https://docs.discord.com/developers/resources/guild-scheduled-event) | Tách quyền tạo sự kiện và quyền quản lý mọi sự kiện, không thấy bước duyệt | Không hợp yêu cầu |

## 2. Ai làm được gì

Hai loại "admin" khác nhau, đừng lẫn:

- **Admin hệ thống:** do Super Admin cấp. Tạo phòng, cộng đồng, giải đấu.
- **Quản trị cộng đồng:** do Chủ cộng đồng đặt, chỉ có quyền trong cộng đồng đó, có thể là User thường.

| Việc | Chủ cộng đồng | Quản trị cộng đồng | Thành viên | Người ngoài, khách |
|---|---|---|---|---|
| Tạo, sửa, hủy kèo trực tiếp | Có | Có | Không | Không |
| Đề xuất kèo | Không cần | Không cần | Có | Không |
| Duyệt, từ chối đề xuất | Có | Có | Không | Không |
| Rút đề xuất đang chờ | – | – | Của mình | Không |
| Đăng ký, dự bị | Có | Có | Có | Không |
| Mở và điều hành phòng của kèo | Theo quyết định 8 trong `COMMUNITY_SCOPE.md` | Như trên | Khi là chủ phòng của kèo; người đã đăng ký mở được phòng từ 15 phút trước giờ | Không |

Admin hệ thống không phải thành viên thì không duyệt được kèo (quyết định 4 trong `COMMUNITY_SCOPE.md` giữ nguyên).

## 3. Luồng

```mermaid
stateDiagram-v2
    [*] --> ChoDuyet: Thành viên gửi đề xuất
    ChoDuyet --> DaDuyet: Chủ hoặc Quản trị duyệt, có thể sửa
    ChoDuyet --> TuChoi: Từ chối kèm lý do
    ChoDuyet --> DaRut: Người đề xuất rút, rời hoặc bị mời ra
    TuChoi --> ChoDuyet: Đề xuất lại (bản mới)
    DaDuyet --> LichKeo: Tạo kèo, người đề xuất được đăng ký số 1
```

1. Thành viên mở Lịch kèo, bấm **Đề xuất kèo**, điền tên, thời gian, thể thức, ghi chú và ô **Tôi nhận làm chủ phòng** (chọn sẵn).
2. Gửi xong, thẻ của họ hiện **Chờ duyệt** trong mục **Đề xuất của tôi**, kèm nút **Rút đề xuất**.
3. Chủ và Quản trị thấy số ở **Cần xử lý** tăng lên. Mục **Đề xuất kèo** nằm trên cùng vì có giờ hẹn.
4. Người duyệt chọn:
   - **Duyệt:** mở form kèo điền sẵn (gồm chủ phòng và Lặp lại mỗi tuần), sửa nếu cần rồi bấm **Duyệt và tạo kèo**.
   - **Từ chối:** nhập lý do 1–200 ký tự.
5. Kết quả hiện ở thẻ của người đề xuất: **Đã duyệt** kèm nút **Xem kèo**, hoặc **Không được duyệt** kèm lý do và nút **Đề xuất lại** (điền sẵn nội dung cũ).

## 4. Quy tắc

| # | Quy tắc |
|---|---|
| P1 | Mỗi thành viên có tối đa 2 đề xuất đang chờ trong một cộng đồng. |
| P2 | Giờ hẹn phải ở tương lai lúc gửi và lúc duyệt. |
| P3 | Đề xuất quá giờ mà chưa duyệt hiện **Đã quá giờ**; người duyệt phải đổi giờ hoặc từ chối. Trạng thái này tính lúc hiển thị, không cần hẹn giờ. |
| P4 | Người đề xuất không sửa đề xuất đã gửi; muốn sửa thì rút rồi gửi lại. |
| P5 | Đề xuất không có "Lặp mỗi tuần". Người duyệt bật được khi duyệt. |
| P6 | Duyệt xong, người đề xuất được đăng ký "Đi" ở số 1. Họ hủy được như mọi người. |
| P7 | Chủ phòng của kèo mặc định là người đề xuất nếu họ nhận, nếu không thì là người duyệt. Người duyệt đổi được sang thành viên khác. |
| P8 | Sau khi duyệt, chỉ Chủ và Quản trị sửa hoặc hủy kèo. |
| P9 | Hai người cùng xử lý một đề xuất: người sau nhận `stale_version`, màn hình tải lại. |
| P10 | Rời hoặc bị mời ra: đề xuất đang chờ chuyển thành đã rút. Kèo chưa mở phòng mà họ làm chủ phòng chuyển chủ phòng về Chủ cộng đồng. |
| P11 | Trong ±2 giờ đã có kèo khác: form duyệt nhắc **Trùng giờ với kèo [tên]**, không chặn. |
| P12 | Người ngoài và thành viên khác không thấy đề xuất đang chờ, kể cả qua RPC. |
| P13 | Công tắc "Duyệt bài viết" của cộng đồng không ảnh hưởng đề xuất kèo: kèo của thành viên luôn phải duyệt. |

P10 sửa luôn một lỗ hổng đang có: `community_remove_member` chưa đổi `host_id`, nên người đã rời vẫn thành chủ phòng khi kèo mở.

## 5. Màn hình

**Lịch kèo, thành viên (390px)**

```
[ Sắp tới (3) | Đã đấu (3) ]   [+ Đề xuất kèo]

Đề xuất của tôi
┌──────────────────────────────────────┐
│ [Chờ duyệt]  [BO3]                   │
│ Kèo tối thứ Bảy                      │
│ T7 12/12 · 20:30 · Bạn làm chủ phòng │
│                     [Rút đề xuất]    │
├──────────────────────────────────────┤
│ [Không được duyệt]  [Từng ván]       │
│ Kèo khuya                            │
│ Lý do: Trùng lịch kèo chính.         │
│                     [Đề xuất lại]    │
└──────────────────────────────────────┘

(thẻ kèo sắp tới như hiện tại)
```

- Nút dùng kiểu viền, không vàng đặc: mỗi màn tối đa một nút vàng đặc.
- Không có đề xuất nào thì ẩn cả mục.
- Lịch kèo trống, thành viên: **Chưa có lịch kèo nào sắp tới** · *Đề xuất một kèo để chủ cộng đồng duyệt.* · nút **Đề xuất kèo**.

**Cần xử lý, Chủ và Quản trị**

```
Cần xử lý (3)
Đề xuất kèo (1)
  Kèo tối thứ Bảy · BO3
  T7 12/12 · 20:30 · Minh Anh đề xuất
  [Từ chối]  [Duyệt]
Yêu cầu tham gia (1) ...
```

**Câu chữ**

| Chỗ | Chữ |
|---|---|
| Nút, tiêu đề form | `Đề xuất kèo` |
| Dòng phụ trong form | `Chủ hoặc quản trị cộng đồng duyệt xong, kèo mới hiện trên lịch.` |
| Ô chọn | `Tôi nhận làm chủ phòng` |
| Nút gửi | `Gửi đề xuất` |
| Toast gửi, rút, từ chối, duyệt | `Đã gửi đề xuất, đang chờ duyệt.` · `Đã rút đề xuất.` · `Đã từ chối đề xuất.` · `Đã duyệt và tạo kèo.` |
| Lỗi `too_many_proposals` | `Bạn đang có 2 đề xuất chờ duyệt. Rút bớt hoặc chờ duyệt xong.` |
| Lỗi `starts_in_past` | `Chọn thời gian trong tương lai.` |

## 6. Contract kỹ thuật

Migration `_11`, `_12` chưa apply nên **sửa thẳng `20261210_11_community_core.sql`**. Nếu lúc làm đã apply thì giữ nguyên byte và viết migration mới.

**Bảng mới `community_event_proposals`** (tách khỏi `community_events` để bản chưa duyệt không lọt vào đăng ký, phòng, thống kê hay màn người ngoài):

```
id uuid, community_id, proposer_id, name (1–80), starts_at, format, note (≤500),
wants_host boolean, status pending|approved|rejected|withdrawn,
reason (≤200), decided_by, decided_at, event_id unique → community_events, created_at
```

RLS bật, thu hồi mọi quyền client như các bảng Cộng đồng khác; thêm tên bảng vào vòng lặp RLS. `tests/community.postgres.mjs` đang đếm 11 bảng, thành 12.

**`CommunityAction` thêm ba loại:**

```ts
| { type: 'propose_event'; proposal: { name: string; starts_at: string; format: CommunityEventFormat; note: string; wants_host: boolean } }
| { type: 'withdraw_proposal'; proposal_id: string }
| { type: 'decide_proposal'; proposal_id: string; approve: true; event: CommunityEventInput }
| { type: 'decide_proposal'; proposal_id: string; approve: false; reason: string }
```

- Quyền: `propose_event` cần `member`; Chủ, Quản trị gọi thì trả `invalid_state`. `withdraw_proposal` chỉ người gửi. `decide_proposal` cần `manager`. Xử lý đề xuất không còn chờ trả `invalid_state`.
- `decide_proposal` duyệt trong một giao dịch: tạo kèo, thêm RSVP `going` cho người đề xuất, ghi `event_id`.

**`CommunitySnapshot` thêm:**

```ts
proposals: { id; proposer_id; name; starts_at; format; note; wants_host;
  status: 'pending' | 'approved' | 'rejected'; reason: string | null; event_id: string | null; created_at }[]
```

Chủ, Quản trị nhận mọi đề xuất đang chờ. Thành viên nhận đề xuất của mình: đang chờ, cùng bản đã duyệt hoặc bị từ chối trong 14 ngày. Người ngoài nhận `[]`.

**Dễ quên**

- `read_community` dựng `people` từ danh sách JSONPath: thêm `$.proposals[*].proposer_id`, thiếu thì tên hiện sai.
- Mock lưu ở `customaov.community-flow.v1`: trình duyệt cũ chưa có `proposals`, `load()` phải bù `[]`, nếu không trang sẽ lỗi.
- `pendingTasks` trong `communityUi.ts` phải cộng số đề xuất đang chờ.
- Dùng lại `EventDialog` cho form duyệt; đừng viết form thứ hai.

## 7. Bỏ chuyển quyền chủ

| Chỗ | Sửa |
|---|---|
| `MembersTab.tsx` | Bỏ nút và hộp xác nhận Chuyển quyền chủ |
| `CommunityDetail.tsx` (xóa cộng đồng), `CommunityList.tsx` (đã đạt giới hạn) | Bỏ câu gợi ý chuyển quyền |
| `communityTypes.ts`, `communityFlow.ts`, SQL `_11` | Bỏ action `transfer_owner` |
| Mã lỗi `owner_must_transfer` | Đổi thành `owner_cannot_leave`: `Chủ cộng đồng không rời được. Muốn dừng thì xóa cộng đồng.` |
| Test mock, `community.postgres.mjs` | Đoạn cuối test SQL dựa vào chuyển quyền (A chuyển cho P14 rồi rời): viết lại bằng xóa cộng đồng |
| `COMMUNITY_CONTRACT.md` | Bỏ dòng `transfer_owner` |

Hệ quả cần biết: Chủ mất tài khoản thì cộng đồng không có ai thay. Khi đó xử lý bằng thao tác database; chưa làm màn hình. Admin hệ thống bị thu quyền vẫn là Chủ cộng đồng đã tạo.

## 8. Tiêu chí nghiệm thu

1. Thành viên gửi đề xuất: người khác và khách không thấy; Chủ thấy trong Cần xử lý.
2. Duyệt có sửa giờ: kèo hiện giờ mới, người đề xuất ở số 1, đúng chủ phòng.
3. Từ chối: người đề xuất thấy lý do, đề xuất lại được.
4. Đề xuất thứ ba khi đang chờ hai cái bị chặn; gọi thẳng RPC cũng bị chặn.
5. Thành viên gọi `create_event` hoặc `decide_proposal` bị `not_manager`.
6. Hai quản trị duyệt cùng lúc chỉ ra một kèo.
7. Thành viên rời khi đề xuất đang chờ: đề xuất biến khỏi Cần xử lý.
8. Không còn chỗ nào nhắc chuyển quyền chủ trong giao diện.

## 9. Ngoài phạm vi

Thông báo đẩy hoặc email, bình chọn cho đề xuất, công tắc tắt đề xuất theo cộng đồng, tự duyệt cho thành viên tin cậy.
