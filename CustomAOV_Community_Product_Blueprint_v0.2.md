# CustomAOV Community — Product Blueprint v0.2

> **Trạng thái:** Product Discovery / Draft — chưa phải đặc tả implementation.  
> **Phạm vi:** Creator Workspace & Member Experience.  

---

## Mục lục

1. [Product Vision & Scope](#i-product-vision--scope)
2. [Hai giao diện chính](#ii-hai-giao-diện-chính)
3. [Creator — Features & User Stories](#iii-creator--feature-inventory--user-stories)
4. [Member — Features & User Stories](#iv-member--feature-inventory--user-stories)
5. [End-to-End User Flows](#v-các-user-flows-kết-nối-hai-vai-trò)
6. [Các quyết định còn mở](#vi-những-quyết-định-còn-mở)

---

## I. Product Vision & Scope

### 1. Product Vision

CustomAOV Community là không gian dành cho người chơi, Content Creator và các nhóm gaming xây dựng, quản lý và phát triển cộng đồng của mình.

Sản phẩm tập trung vào hai giá trị:

**Gaming Management:** Giúp Creator tổ chức các hoạt động chơi game, tạo phòng, lựa chọn thành viên và kết nối với các tính năng Room/Quick Team của CustomAOV.

**Community Engagement:** Giúp Creator và Member trao đổi thông tin, đăng bài, bình luận, thông báo hoạt động và duy trì kết nối giữa các sự kiện gaming.

Community không được thiết kế để thay thế toàn bộ mạng xã hội hoặc nền tảng livestream. Nó bổ sung những công cụ quản lý và tổ chức hoạt động gaming mà Creator có thể sử dụng cùng các kênh hiện tại.

### 2. Đối tượng sử dụng

#### Creator

Một người dùng CustomAOV sở hữu Community và chịu trách nhiệm vận hành Community đó.

Creator có thể là streamer, TikToker, người tổ chức custom match, quản lý câu lạc bộ gaming hoặc đơn giản là người tạo nhóm chơi game.

Không yêu cầu xác minh tư cách Content Creator để tạo Community trong MVP.

#### Member

Một người dùng tham gia Community để theo dõi nội dung, giao lưu, tham gia hoạt động và chơi game cùng các thành viên khác.

Một tài khoản có thể sở hữu Community riêng và đồng thời là Member của nhiều Community khác.

#### Visitor

Người đang xem thông tin Community nhưng chưa tham gia. Phạm vi nội dung Visitor được xem chưa được chốt.

### 3. Business Rules đã chốt

#### COM-BR-01 — Community Creation

Mọi tài khoản CustomAOV hợp lệ đều có thể tạo Community. Không cần được nền tảng phê duyệt trước.

#### COM-BR-02 — Community Ownership

Trong MVP, mỗi tài khoản được sở hữu tối đa một Community. Thiết kế sản phẩm phải cho phép mở rộng giới hạn này trong tương lai.

#### COM-BR-03 — Membership Mode

Creator có thể chọn một trong ba chế độ tham gia:

- Tự động tham gia.
- Gửi yêu cầu và chờ duyệt.
- Chỉ tham gia qua lời mời.

#### COM-BR-04 — Posting Mode

Creator có thể chọn:

- Member đăng bài tự động.
- Bài của Member cần phê duyệt trước.

#### COM-BR-05 — Community Positioning

Gaming là giá trị cốt lõi. Đăng bài, thông báo và tương tác xã hội là những công cụ hỗ trợ hoạt động cộng đồng.

#### COM-BR-06 — Identity

Community sử dụng danh tính Profile CustomAOV. Game Profile là thông tin riêng biệt và không quyết định quyền sở hữu Community.

### 4. Mục tiêu MVP đề xuất

Một người dùng có thể tạo Community, mời hoặc tiếp nhận thành viên, quản lý nội dung, đăng thông báo và tổ chức hoạt động gaming thông qua Room. Trong Room, Host có thể tìm kiếm và thêm trực tiếp các tài khoản Member thật của Community vào danh sách/Queue (khác với Quick Add chỉ nhập tên).

Member có thể tìm Community, tham gia và tương tác. Khi được Host thêm từ danh sách Community Member vào Room, người đó được biểu diễn bằng Profile CustomAOV thật, không phải người chơi tạm chỉ có tên được nhập thủ công.

Các luồng phải kết nối được với nhau từ đầu đến cuối trong trải nghiệm Mock.

### 5. Ngoài phạm vi MVP đề xuất

- Chat realtime riêng của Community.
- Hệ thống thanh toán và membership trả phí.
- Creator analytics nâng cao.
- Tournament backend tích hợp sâu.
- Hệ thống xác minh Creator hoặc danh tính pháp lý.
- Automation và moderation nâng cao.

Các mục này chưa bị loại khỏi tầm nhìn sản phẩm; chỉ chưa nằm trong phạm vi MVP đề xuất.

---

## II. Hai giao diện chính
Creator Workspace tập trung vào quản trị và tổ chức, trong khi Member Experience tập trung vào khám phá, tương tác và tham gia hoạt động.

Cả hai dùng chung một Community, nhưng cách tổ chức navigation và thông tin ưu tiên sẽ khác nhau.
### Creator Workspace

Mục tiêu: biết Community đang diễn ra điều gì, điều gì cần xử lý và làm thế nào để tổ chức hoạt động tiếp theo.

**Nhóm màn hình đề xuất:**

> Overview · Community Profile · Members · Posts & Moderation · Announcements · Rooms · Roles · Settings

### Member Experience

Mục tiêu: tìm được cộng đồng phù hợp, theo dõi những gì diễn ra và tham gia dễ dàng.

**Nhóm màn hình đề xuất:**

> Discover · My Communities · Community Home · Forum · Announcements · Members · Rooms · My Activity

Một chi tiết quan trọng: Creator vẫn có thể xem Community của mình như một Member để biết trải nghiệm mà fan đang nhìn thấy. Tuy nhiên, việc có cần một nút View as Member hay không sẽ chốt khi thiết kế các màn hình.

---

## III. Creator — Feature Inventory & User Stories

Tôi chia thành tám nhóm chức năng, đi từ khởi tạo Community đến vận hành hằng ngày.

| ID | Tính năng | User story | Đầu ra người dùng mong đợi | Scope sơ bộ |
| --- | --- | --- | --- | --- |
| CRE-01 | Tạo Community | Là người dùng, tôi muốn tạo Community của riêng mình. | Community có tên, hình ảnh, mô tả và trang riêng. | MVP |
| CRE-02 | Chỉnh sửa thông tin | Là Creator, tôi muốn thay đổi hình ảnh, mô tả và thông tin Community. | Thay đổi được hiển thị thống nhất cho Member. | MVP |
| CRE-03 | Dashboard | Là Creator, tôi muốn biết Community đang có gì cần xử lý. | Thấy tổng quan thành viên, yêu cầu và bài chờ duyệt. | MVP |
| CRE-04 | Chế độ tham gia | Tôi muốn bật tự động, cần duyệt hoặc chỉ lời mời. | Cách gia nhập của Member thay đổi theo cấu hình. | MVP |
| CRE-05 | Duyệt thành viên | Tôi muốn xem và xử lý yêu cầu tham gia. | Approve/Reject và trạng thái được cập nhật. | MVP |
| CRE-06 | Quản lý Member | Tôi muốn tìm, xem và quản lý thành viên. | Danh sách thành viên có tìm kiếm và thao tác quản lý. | MVP |
| CRE-07 | Mời thành viên | Tôi muốn mời người dùng vào Community. | Người nhận có thể chấp nhận hoặc từ chối. | MVP |
| CRE-08 | Phân quyền | Tôi muốn chỉ định Admin. | Người được phân quyền có giao diện và hành động phù hợp. | MVP đề xuất |
| CRE-09 | Đăng bài | Tôi muốn đăng nội dung vào Community. | Bài được xuất bản và hiển thị trong Forum. | MVP |
| CRE-10 | Duyệt bài | Tôi muốn phê duyệt hoặc từ chối bài Member. | Bài được xuất bản hoặc từ chối đúng trạng thái. | MVP |
| CRE-11 | Quản lý nội dung | Tôi muốn ghim, ẩn hoặc gỡ bài khi cần. | Nội dung và vị trí hiển thị thay đổi theo hành động. | MVP |
| CRE-12 | Thông báo | Tôi muốn đăng lịch live hoặc thông báo hoạt động. | Member nhìn thấy thông báo nổi bật. | MVP |
| CRE-13 | Add Community Members to Room | Là Host, tôi muốn nhập ký tự để tìm Member thuộc Community, chọn Profile khớp và nhấn Add để thêm trực tiếp người đó vào Room/Queue. | Người được thêm là tài khoản CustomAOV thật, khác với Quick Add chỉ nhập tên; Room có thể gắn lịch sử/kết quả với tài khoản để phục vụ điểm và thành tích thật trong tương lai. | MVP |
| CRE-14 | Quản lý hoạt động | Tôi muốn xem những Room hoặc hoạt động mình tổ chức. | Có nơi theo dõi hoạt động và kết quả liên quan. | MVP đề xuất |
| CRE-15 | Creator Settings | Tôi muốn điều chỉnh cách Community vận hành. | Các thiết lập có hiệu lực và dễ hiểu. | MVP |
| CRE-16 | Creator Analytics | Tôi muốn biết Community phát triển và tương tác ra sao. | Có báo cáo số liệu theo thời gian. | Sau MVP |

### CRE-13 — Add Community Members to Room

**Trạng thái: Đã chốt hướng sản phẩm.**

#### Mục tiêu
Cho phép Host thêm nhanh người chơi vào Room bằng cách tra cứu Member đã thuộc Community, thay vì phải gõ tên một người chơi giả lập như luồng Quick Add hiện tại. Trải nghiệm vẫn nhanh như Quick Add nhưng đối tượng được thêm là một tài khoản CustomAOV có Profile thật.

#### User story
Là Host của Room, tôi muốn nhập một phần tên người chơi, xem các Community Member khớp nhất, chọn đúng Profile và nhấn Add, để người đó xuất hiện ngay trong Room/Queue dưới danh tính tài khoản thật.

#### Luồng chính — Search → Select → Add
1. Host mở Room đang quản lý và chọn nguồn thêm người chơi **Community Members** (bên cạnh Quick Add nếu giao diện có cả hai lựa chọn).
2. Host chọn Community có thể sử dụng để lấy danh sách Member; trong MVP, ưu tiên Community gắn với ngữ cảnh Host đang tổ chức Room.
3. Host nhập một hoặc nhiều ký tự vào ô Search.
4. Hệ thống lọc các tài khoản hiện là Member của Community, hiển thị các kết quả khớp gần nhất theo từ khóa. Kết quả có thể hiển thị avatar, Username/Profile name và thông tin công khai cần thiết để phân biệt người trùng tên.
5. Host chọn một kết quả cụ thể từ danh sách gợi ý; lựa chọn là **tài khoản**, không phải chuỗi ký tự đang gõ.
6. Host nhấn **Add**. Người đã chọn được **thêm trực tiếp** vào danh sách người chơi/Queue của Room, theo mô hình thao tác Quick Add nhưng gắn với Profile thật. **Không có bước bắt buộc gửi lời mời/chờ Accept** trong luồng CRE-13 đã chốt.
7. Room hiển thị người chơi vừa thêm với thông tin từ Profile. Khi dùng cho trận đấu/kết quả, người chơi này có danh tính tài khoản để liên kết dữ liệu về sau.

#### Phân biệt với Quick Add
- **Quick Add:** Host nhập tên tự do → Add → tạo một entry người chơi thủ công, không bảo đảm liên kết với tài khoản CustomAOV thật.
- **Add from Community:** Host nhập từ khóa → chọn Member từ kết quả tra cứu → Add → tạo entry gắn với tài khoản CustomAOV thật của Member được chọn.
- Chỉ nhập một tên trùng với Member nhưng **không chọn từ kết quả tìm kiếm** thì không được tự suy diễn thành tài khoản thật.
- Việc Username thay đổi về sau không được khiến lịch sử và kết quả gắn nhầm người; định danh tài khoản cần được giữ ổn định ở cấp nghiệp vụ (không yêu cầu quyết định schema trong tài liệu này).

#### Ý tưởng giá trị tương lai — Chưa phải tính năng tính điểm của MVP
Khi Room có kết quả được ghi nhận, hệ thống trong tương lai có thể liên kết lịch sử tham gia, thắng/thua, điểm và thành tích với chính Profile người chơi đã được thêm. Điều này tạo sự khác biệt với entry Quick Add chỉ có tên. **Chưa cam kết triển khai tính điểm, cộng điểm hoặc xác thực kết quả trong MVP Community.**

#### Những gì Interactive Mock cần thể hiện
- Một đường vào rõ ràng cho **Add from Community** và khả năng phân biệt với **Quick Add**.
- Ô Search thay đổi kết quả theo ký tự Host nhập; danh sách gợi ý có thứ tự khớp và trạng thái không tìm thấy.
- Host chọn được đúng tài khoản trong trường hợp nhiều Username gần giống nhau.
- Trạng thái selected, Add, kết quả sau Add và danh sách/Queue được cập nhật ngay.
- Các tình huống cần minh họa: danh sách Community trống, không có kết quả, người đã có trong Room, Room đầy, kết quả tìm kiếm thay đổi khi nhập, Member bị xóa khỏi Community trước lúc Add.
- Người được Add có Profile mở được và được nhận diện là **linked account**, không phải manual guest.

#### Ranh giới chưa khóa
- Trạng thái hiện diện/online của Member được Add, phương thức thông báo cho họ và chính sách chống lạm dụng sẽ được review sau khi trải nghiệm Mock được dựng; chúng **không biến thao tác Add thành Invite/Accept**.
- Cách lưu ID, xác thực quyền Host, chống trùng ở backend, chính sách ghi nhận trận và công thức điểm sẽ thiết kế/siết ở phase implementation sau khi review Mock.

---

## IV. Member — Feature Inventory & User Stories

| ID | Tính năng | User story | Đầu ra người dùng mong đợi | Scope sơ bộ |
| --- | --- | --- | --- | --- |
| MEM-01 | Discover | Tôi muốn tìm và khám phá các Community. | Có danh sách Community và công cụ tìm kiếm. | MVP |
| MEM-02 | Community Detail | Tôi muốn xem Community trước khi tham gia. | Thấy giới thiệu, Creator và nội dung được phép xem. | MVP |
| MEM-03 | Join Community | Tôi muốn tham gia Community phù hợp. | Được tham gia ngay hoặc chuyển sang trạng thái chờ. | MVP |
| MEM-04 | Join Request | Tôi muốn biết yêu cầu của mình đã được duyệt chưa. | Có trạng thái Pending/Approved/Rejected. | MVP |
| MEM-05 | Community Invitation | Tôi muốn chấp nhận hoặc từ chối lời mời tham gia. | Membership cập nhật theo lựa chọn. | MVP |
| MEM-06 | My Communities | Tôi muốn xem những Community đã tham gia. | Có danh sách để truy cập nhanh. | MVP |
| MEM-07 | Community Feed | Tôi muốn xem bài viết và các hoạt động gần đây. | Feed hiển thị nội dung theo quy tắc Community. | MVP |
| MEM-08 | Create Post | Tôi muốn chia sẻ bài viết với cộng đồng. | Bài được đăng ngay hoặc chờ duyệt. | MVP |
| MEM-09 | Comments | Tôi muốn bình luận và trao đổi. | Bình luận xuất hiện trong bài viết. | MVP |
| MEM-10 | Reactions | Tôi muốn bày tỏ tương tác đơn giản. | Có thể thích/bỏ thích bài viết. | MVP đề xuất |
| MEM-11 | Announcements | Tôi muốn theo dõi lịch live và thông báo. | Thấy thông báo từ Creator. | MVP |
| MEM-12 | Member Directory | Tôi muốn tìm người trong Community. | Xem danh sách và truy cập Profile công khai. | MVP đề xuất |
| MEM-13 | Leave Community | Tôi muốn rời một Community. | Quan hệ thành viên kết thúc và giao diện cập nhật. | MVP |
| MEM-14 | Report Content | Tôi muốn báo cáo bài viết có vấn đề. | Có thể gửi báo cáo để người quản lý xử lý. | MVP đề xuất |

Một điểm tôi muốn nhấn mạnh là Member không nên bị biến thành người chỉ đọc và chờ Creator điều hành.

Member cũng tạo giá trị cho Community thông qua bài viết, bình luận, giúp đỡ nhau, tổ chức chơi cùng nhau và tham gia hoạt động.

---

## V. Các User Flows kết nối hai vai trò
Tôi đề xuất tối thiểu sáu luồng liên vai trò để sau này dùng làm tiêu chuẩn kiểm tra Interactive Mock.
| Flow | Creator | Member | Trạng thái kết thúc cần thấy |
| --- | --- | --- | --- |
| FLOW-01 — Community Creation | Tạo và cấu hình Community | Tìm thấy Community | Community sẵn sàng tiếp nhận thành viên |
| FLOW-02 — Membership Approval | Bật cần duyệt, xử lý yêu cầu | Gửi yêu cầu, xem trạng thái | Thành viên được duyệt và truy cập nội dung phù hợp |
| FLOW-03 — Invitation | Gửi lời mời tham gia | Chấp nhận hoặc từ chối | Hai bên thấy trạng thái nhất quán |
| FLOW-04 — Post Moderation | Bật chế độ duyệt, xử lý bài | Đăng bài, theo dõi trạng thái | Bài xuất hiện hoặc bị từ chối |
| FLOW-05 — Announcement | Đăng thông báo lịch custom/live | Xem thông báo | Member nhận biết được hoạt động sắp tới |
| FLOW-06 — Add Community Members to Room | Host nhập ký tự tìm Member → chọn đúng Profile từ kết quả khớp → Add trực tiếp vào Room/Queue | Member được hiển thị bằng tài khoản/Profile thật (không yêu cầu Accept trong thao tác Add) | Queue cập nhật đúng người; entry gắn với Profile thật và có khả năng liên kết lịch sử/kết quả/điểm trong tương lai |

---

## VI. Những quyết định còn mở
Đây là phần giúp chúng ta biết chính xác còn thiếu thông tin gì trước khi một AI có thể tạo Mock hoàn chỉnh.
| Chủ đề | Câu hỏi sản phẩm còn thiếu |
| --- | --- |
| Community visibility | Visitor được xem nội dung nào trước khi tham gia? -> chưa ràng buộc |
| Community customization | Creator tùy chỉnh bố cục/nội dung đến mức nào? -> chưa ràng buộc |
| Forum | Bài đăng hỗ trợ text, ảnh, video, link đến đâu trong MVP? -> chưa ràng buộc |
| Member posting | Member có thể đăng ở mọi khu vực hay chỉ Forum? -> chưa ràng buộc |
| Announcements | Là loại bài viết đặc biệt hay một khu vực riêng? -> chưa ràng buộc |
| Room integration | Ai có quyền tạo Community Room và Add Member? -> Host; đã chốt Search → Select → Add trực tiếp, không phải Invite/Accept. Cách thông báo/hiện diện của người được Add để Mock đề xuất và review sau. |
| Moderation | Phạm vi quyền Admin/Moderator mặc định đến đâu? -> chưa ràng buộc |
| Notifications | Member nhận thông báo qua khu vực trong app hay có email/push? -> chưa |
| Ownership lifecycle | Community có thể xóa, giải thể hoặc chuyển Owner không? -> có |
| Creator identity | Profile Creator hiển thị gì khác Profile người dùng thường? -> chưa ràng buộc |


> **Nguyên tắc Creative Exploration:** Những phần **chưa ràng buộc** là không gian để AI đề xuất trong Mock. Các phương án AI tự bổ sung chỉ là **đề xuất**, không tự động trở thành yêu cầu MVP. Sau khi review Mock, team và PO mới quyết định.
