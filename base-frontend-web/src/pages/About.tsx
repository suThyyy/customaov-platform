import type { ReactNode } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { ButtonLink } from '../components/ui/Button'
import { Card, Eyebrow } from '../components/ui/primitives'
import UltimateSplitDemo from '../components/domain/ultimate-split/UltimateSplitDemo'

const shot = (name: string) => `/about/${name}`

function Chapter({ id, no, title, children }: { id: string; no: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-16 scroll-mt-24">
      <p className="text-sm font-semibold text-gold">{no}</p>
      <h2 id={`${id}-title`} className="mt-2 font-display text-2xl font-bold">{title}</h2>
      <div className="mt-4 flex flex-col gap-4 text-base leading-relaxed text-fg/90">{children}</div>
    </section>
  )
}

function Shot({ src, alt, caption, width, height, narrow, span }: { src: string; alt: string; caption: string; width: number; height: number; narrow?: boolean; span?: boolean }) {
  return (
    <figure className={narrow ? 'min-w-0' : span ? 'min-w-0 sm:col-span-3' : 'min-w-0 sm:col-span-2'}>
      <img
        src={shot(src)}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-card border border-line bg-surface-2"
      />
      <figcaption className="mt-2 text-sm text-fg-muted">{caption}</figcaption>
    </figure>
  )
}

function Feature({ title, children, shots }: { title: string; children: ReactNode; shots: ReactNode }) {
  return (
    <Card className="grid min-w-0 gap-6 p-4 md:p-6">
      <div className="min-w-0">
        <h3 className="text-lg font-semibold">{title}</h3>
        <div className="mt-3 flex flex-col gap-3 text-base leading-relaxed text-fg/90">{children}</div>
      </div>
      <div className="grid min-w-0 items-start gap-4 sm:grid-cols-3">{shots}</div>
    </Card>
  )
}

const DISCIPLES = [
  {
    name: 'Huy Hoàng',
    title: 'Siêu Cấp Junior Tam Tu · BA kiêm Dev kiêm QC, tu hành tại VNPost Tông',
    wish: 'Nền tảng chuẩn hóa trình độ, chống smurf: lưu kết quả từng trận custom, thông số từng người (tỉ lệ thắng, hay đi đường nào, thuận tay con nào).',
  },
  {
    name: 'Việt Hoàng 1',
    title: 'Minh chủ Võ Lâm Đại Hội',
    wish: 'Quản lý và tổ chức giải đấu, xây dựng cộng đồng, gom tán tu bốn phương về một mối.',
  },
  {
    name: 'Hòa Bình',
    title: 'Đệ tử chân truyền phái Data Engineering',
    wish: 'Thiên Cơ Thuật: từ dữ liệu trận đấu mà phân tích, dự đoán lối chơi và cách chơi của từng người.',
  },
]

const UNFINISHED = [
  ['Thiên Cơ Thuật & soi trình bằng dữ liệu thật', 'Chờ Thiên Đạo Garena mở API lịch sử đấu. Hiện kết quả là do chủ phòng tự báo, chưa được game xác minh.'],
  ['Đại chiêu chia đội', 'Bản mock ở trên. Đưa vào Chia đội nhanh, Phòng và Chế độ trình chiếu là bước sau.'],
  ['Random tướng theo bể của từng đường, Hộp bí ẩn, Chế độ trình chiếu', 'Nút đã gắn trong phòng, linh lực chưa bơm vào. Phòng hiện mới có Xếp tự động: random đường và tướng trên toàn bộ bể tướng.'],
  ['Tàng Kinh Các (Bách khoa Liên Quân)', 'Đã gom và làm sạch dữ liệu 130 tướng, trang bị, ngọc, phép bổ trợ, phù hiệu. Trang xem đang làm.'],
  ['Đề xuất kèo & cấp quyền Trưởng lão', 'Đệ tử đề xuất kèo trong cộng đồng, chủ cộng đồng duyệt. Chưởng môn cấp quyền Admin ngay trên web.'],
  ['Võ Lâm Đại Hội bản đầy đủ', 'Giải đấu hiện còn chạy dữ liệu mẫu.'],
]

const TOC = [
  ['khoi-nguyen', '1. Xếp Mâm Đại Pháp'],
  ['huy-hoang', '2. Bài toán mới'],
  ['phi-thang', '3. Phi thăng'],
  ['dai-chieu', '4. Đại chiêu chia đội'],
  ['chua-khai-quang', '5. Chưa khai quang'],
  ['tom-lai', 'Tóm lại'],
]

export default function About() {
  return (
    <article className="pb-16">
      <header className="grid items-center gap-8 pt-8 md:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0">
        <Eyebrow className="text-sm">Câu chuyện CustomAOV</Eyebrow>
        <h1 className="mt-2 font-display text-4xl leading-tight font-bold text-balance">
          CustomAOV Ký: từ cái bàn chia đội <span className="text-gold-gradient">đến tông môn Liên Quân</span>
        </h1>
        <p className="mt-4 text-lg text-fg/90">
          Web này giúp anh em chơi Liên Quân tổ chức kèo custom cho đỡ cãi nhau: chia đội công bằng theo trình thật, mở
          phòng đánh nhiều ván, lập cộng đồng, rồi tiến tới lưu thông số để chống smurf. Muốn biết vì sao nó ra đời thì
          đọc tiếp, chuyện hơi dài và hơi bẩn.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink to="/quick-team" pill size="lg" className="px-8" rightIcon={<ArrowRight size={20} aria-hidden />}>
            Chia đội ngay
          </ButtonLink>
          <ButtonLink to="/gioi-thieu#dai-chieu" pill size="lg" variant="outline" className="px-8">
            Xem đại chiêu
          </ButtonLink>
        </div>
        </div>
        <figure className="min-w-0">
          <img
            src={shot('ultimate-ilumia.gif')}
            alt="Hiệu ứng Thần trận: pháp trận giáng xuống từng vị trí rồi hiện hai đội Xanh và Đỏ"
            width={720}
            height={555}
            className="h-auto w-full rounded-card border border-line bg-surface-2 shadow-[var(--shadow-card)]"
          />
          <figcaption className="mt-2 text-sm text-fg-muted">Đại chiêu Thần trận chia 10 người thành hai đội cân điểm.</figcaption>
        </figure>
      </header>

      <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_224px] lg:gap-12">
      <div className="min-w-0">

      <Chapter id="khoi-nguyen" no="Chương 1" title="Xếp Mâm Đại Pháp">
        <p>
          Thuở hỗn độn sơ khai, khi Thiên Đạo Garena chưa thèm để ý tới đám phàm nhân hay leo rank, có một nhóm đạo hữu
          ngày ngày tụ tập đánh custom nội bộ cho vui. Người cầm trịch là <strong>Vũ</strong>, tu vi khi ấy chỉ ở Luyện
          Khí tầng ba nhưng con mắt nhìn đời thì sắc như Thiên Nhãn. Mỗi lần mở kèo là một lần đại chiến <em>trước</em>{' '}
          khi vào trận: ném xúc xắc thì có ván một bên toàn Cao Thủ, bên kia toàn tu sĩ vừa trúc cơ. Chia theo rank thì
          càng sai, vì ai cũng biết có những lão quái <strong>rank Bạch Kim mà trình Thách Đấu</strong>, giả heo ăn thịt
          hổ, vào trận một mình gánh cả team.
        </p>
        <p>
          Vũ đi khắp giang hồ tìm pháp bảo chia đội. Bên Liên Minh bảo vật nhiều như lá mùa thu, bên Liên Quân đếm trên
          đầu ngón tay, mà món nào cũng chưa hợp ý tông môn: lúc muốn random cho vui, lúc muốn chia đều sức mạnh thật sự,
          lúc lại muốn random cả đường lẫn tướng. Thế là Vũ bế quan, luyện ra <strong>Xếp Mâm Đại Pháp</strong>: chia
          người theo 5 mâm, mâm 1 là trùm nặng 8 điểm, rồi tới 4, 2, 1, mâm 5 chỉ nặng 0,5. Ai trình tới đâu ngồi mâm đó,
          không cần nhìn rank.
        </p>
        <p>
          Pháp bảo đời đầu là một trang web đặt trên GitHub Pages (
          <a className="text-gold underline underline-offset-2 hover:text-gold-300" href="https://suthyyy.github.io/customAOV/" target="_blank" rel="noreferrer">
            suthyyy.github.io/customAOV
          </a>
          ), chỉ phục vụ nội bộ và chưa từng xuất thế.
        </p>
      </Chapter>

      <Chapter id="huy-hoang" no="Chương 2" title="Một ngày đẹp trời, có người ỉa ra bài toán mới">
        <p>
          Thời gian trôi, pháp bảo nằm im trong động phủ. Bỗng một ngày đẹp trời, <strong>Huy Hoàng</strong>, người hồi
          khởi xướng chẳng nói câu nào, đột nhiên xuất quan và <strong>ỉa ra một bài toán mới</strong>. Sau nhiều đêm lướt
          TikTok xem các trận giao lưu, Huy Hoàng thấy host toàn chia đội bằng Excel. Không ai xếp theo trình, không có
          thông số của từng người, người lạ vào kèo thì smurf tung hoành như chỗ không người.
        </p>
        <p>
          Từ đó Huy Hoàng muốn dựng một nền tảng chuẩn hóa trình độ, chống smurf, nơi lưu lại kết quả từng trận và thông
          số của từng tu sĩ. Có điều muốn soi lịch sử đấu thì phải xin Thiên Đạo Garena mở API, mà cửa này khó vào hơn
          Cấm Địa. Huy Hoàng mở đầu thì cả tông môn hưởng ứng, <strong>mỗi người ỉa thêm một bãi</strong>.
        </p>
      </Chapter>

      <section aria-label="Các đạo hữu và tâm nguyện" className="mt-6 grid gap-4 md:grid-cols-3">
        {DISCIPLES.map((d) => (
          <Card key={d.name} className="min-w-0 p-4">
            <h3 className="text-lg font-semibold">{d.name}</h3>
            <p className="mt-1 text-sm text-gold">{d.title}</p>
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">{d.wish}</p>
          </Card>
        ))}
      </section>

      <Chapter id="phi-thang" no="Chương 3" title="Phi thăng: trong động phủ giờ có gì">
        <p>
          Từ ngày 15/11/2026 tông môn khởi công xây lại từ đầu. Tới giữa tháng 12 đã hơn 250 commit, có cả một đàn linh
          thú AI (Claude, Codex, Gemini) được thuê về chia nhau code và review chéo. Ngày 02/12/2026 pháp bảo chính thức
          phi thăng lên Vercel, chạy bằng React và Supabase. Phòng và Cộng đồng đã dùng dữ liệu thật; Giải đấu còn là dữ
          liệu mẫu.
        </p>
      </Chapter>

      <div className="mt-6 flex flex-col gap-6">
        <Feature
          title="Chia đội nhanh: không cần đăng nhập"
          shots={
            <>
              <Shot src="quick-team.webp" alt="Màn Chia đội nhanh với hai đội Xanh và Đỏ đã chia theo mâm" caption="Nhập 10 người, chọn Theo mâm, bấm chia là có hai đội kèm tổng điểm." width={1100} height={1046} />
              <Shot src="quick-team-mobile.webp" alt="Chia đội nhanh trên điện thoại" caption="Trên điện thoại cũng chia được, dán thẳng vào Zalo." width={764} height={1560} narrow />
            </>
          }
        >
          <p>Nhập 10 người rồi chọn một trong ba tâm pháp:</p>
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li><strong>Ngẫu nhiên:</strong> phó mặc số trời.</li>
            <li><strong>Theo mâm:</strong> Xếp Mâm Đại Pháp, cách mặc định.</li>
            <li><strong>Theo rank:</strong> đủ 32 cảnh giới, từ Đồng III tới Chiến Thần.</li>
          </ul>
          <p>
            Thuật toán thử hết 252 cách chia 10 người thành hai đội 5 rồi chọn cách cân nhất. Host không ưng thì tự tay
            đổi chỗ, nhập ID phòng trong game, bấm sao chép hoặc chia sẻ.
          </p>
        </Feature>

        <Feature
          title="Phòng: đánh nhiều ván không phải gom lại từ đầu"
          shots={
            <>
              <Shot src="room-split.webp" alt="Phòng ở bước chia đội, có hàng chờ" caption="Gom người, hàng chờ, chia đội rồi bấm Bắt đầu trận để khóa đội hình." width={2560} height={1472} span />
              <Shot src="room-ingame.webp" alt="Phòng đang đấu, đã xếp đường và tướng" caption="Đang đấu: xếp đường và tướng, gửi ID phòng trong game." width={1744} height={934} span />
              <Shot src="room-result.webp" alt="Nhập kết quả và tỷ số loạt BO" caption="Nhập kết quả, theo dõi tỷ số loạt và lịch sử từng ván." width={2560} height={1472} span />
            </>
          }
        >
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li><strong>Từng ván</strong> hoặc <strong>BO3/BO5/BO7</strong>, mức độ Vui vẻ hoặc Nghiêm túc.</li>
            <li>Có <strong>hàng chờ</strong>: đánh xong một ván, chủ phòng chọn giữ đội chơi tiếp hoặc đổi người từ hàng chờ vào.</li>
            <li>Bấm Bắt đầu trận là <strong>khóa đội hình</strong>. Đường và tướng vẫn sửa được, có nút Xếp tự động để random cả hai.</li>
            <li>Chủ phòng gửi <strong>ID phòng trong game</strong> cho đúng 10 người trong trận; trên điện thoại có nút <strong>Mở Liên Quân</strong>.</li>
            <li>Kết quả đã xác nhận thì không ai sửa được. Web ghi rõ là <em>chủ phòng tự báo, chưa được game xác minh</em>: lừa đạo hữu thì được, lừa Thiên Đạo thì không.</li>
          </ul>
        </Feature>

        <Feature
          title="Cộng đồng: bang hội, bảng tin và lịch kèo"
          shots={
            <>
              <Shot src="community-feed.webp" alt="Bảng tin của một cộng đồng" caption="Bảng tin: đăng bài, ghim, thích, bình luận." width={2560} height={1472} span />
              <Shot src="community-schedule.webp" alt="Lịch kèo của một cộng đồng" caption="Lịch kèo: đăng ký, dự bị, phòng tự mở trước giờ hẹn." width={1648} height={1364} span />
            </>
          }
        >
          <ul className="flex list-disc flex-col gap-2 pl-6">
            <li>Lập bang, xin vào nhóm kín, duyệt thành viên, phân quyền quản trị.</li>
            <li>Lên lịch kèo, đăng ký theo thứ tự, đủ chỗ thì vào dự bị. Người đầu tiên bấm Vào phòng từ 15 phút trước giờ hẹn sẽ mở phòng.</li>
            <li>Bảng <strong>Xếp hạng</strong> và mục <strong>Đã đấu</strong> lấy từ các ván đã xác nhận.</li>
          </ul>
        </Feature>

        <Feature
          title="Võ Lâm Đại Hội (giải đấu) và phân cấp tông môn"
          shots={<Shot src="tournaments.webp" alt="Danh sách giải đấu cộng đồng" caption="Danh sách giải đấu, hiện còn là dữ liệu mẫu." width={2560} height={1364} span />}
        >
          <p>Tạo giải, đăng ký đội (5 chính, tối đa 2 dự bị), bốc thăm nhánh loại trực tiếp, nhập tỉ số. Đất của Việt Hoàng 1, đang xây tiếp.</p>
          <p>
            Phân cấp: <strong>Khách</strong> vãng lai dùng Chia đội nhanh; <strong>Đệ tử</strong> đăng nhập để vào phòng,
            tham gia kèo; <strong>Trưởng lão</strong> (Admin) mới được mở phòng, lập cộng đồng và giải; trên cùng là{' '}
            <strong>Chưởng môn</strong>. Ai cũng tự mở phòng thì loạn giang hồ.
          </p>
        </Feature>
      </div>

      <Chapter id="dai-chieu" no="Chương 4" title="Đại chiêu chia đội">
        <p>
          Chia đội xong mà hiện kết quả khô khốc thì phí. Vũ muốn mỗi lần bấm chia là <strong>tung một chiêu cuối</strong>:
        </p>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>
            <strong>Thần trận (Ilumia):</strong> pháp trận ánh sáng giáng xuống cùng lúc cả 10 vị trí, nổ sáng rồi lộ tên
            từng người.
          </li>
          <li>
            <strong>Triệu hồi hắc ám (Evita):</strong> lõi hắc ám nạp năng lượng, ma vật lần lượt lao ra nổ từng người vào
            từng slot.
          </li>
        </ul>
        <p>
          Dưới đây là bản mock chạy thật: đội được chia bằng đúng thuật toán của web, hiệu ứng tự vẽ (không dùng hình ảnh
          của game). Có nút Bỏ qua, và máy nào bật giảm chuyển động thì hiện kết quả ngay.
        </p>
      </Chapter>

      <div className="mt-6">
        <UltimateSplitDemo />
      </div>
      <p className="mt-3 text-sm text-fg-muted">
        Bản GIF để gửi nhóm chat:{' '}
        <a className="text-gold underline underline-offset-2 hover:text-gold-300" href={shot('ultimate-ilumia.gif')} target="_blank" rel="noreferrer">Thần trận</a>
        {' · '}
        <a className="text-gold underline underline-offset-2 hover:text-gold-300" href={shot('ultimate-evita.gif')} target="_blank" rel="noreferrer">Triệu hồi hắc ám</a>
      </p>

      <Chapter id="chua-khai-quang" no="Chương 5" title="Pháp bảo chưa khai quang">
        <p>Đường tu tiên còn dài. Những món sau đã có chỗ đứng nhưng chưa xong:</p>
      </Chapter>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {UNFINISHED.map(([title, desc]) => (
          <li key={title} className="min-w-0 rounded-card border border-line bg-surface p-4">
            <p className="flex items-start gap-2 font-semibold">
              <Sparkles size={18} aria-hidden className="mt-1 shrink-0 text-gold" />
              <span className="min-w-0">{title}</span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">{desc}</p>
          </li>
        ))}
      </ul>

      <Card id="tom-lai" className="mt-16 scroll-mt-24 p-6 md:p-8">
        <h2 className="font-display text-2xl font-bold">Tóm lại cho người không biết gì</h2>
        <ul className="mt-4 flex list-disc flex-col gap-2 pl-6 text-base text-fg/90">
          <li>Chia đội công bằng theo trình thật (theo mâm), không chỉ theo rank. Chia nhanh thì không cần đăng nhập.</li>
          <li>Phòng đấu có hàng chờ, BO3/BO5/BO7, xếp đường và tướng, ghi kết quả và khóa lại để không ai sửa bậy.</li>
          <li>Cộng đồng có bảng tin, lịch kèo, xếp hạng. Giải đấu đang làm.</li>
          <li>Sau này: lưu thông số người chơi để chống smurf, phân tích lối chơi.</li>
        </ul>
        <p className="mt-4 text-base text-fg/90">
          Từng ấy bãi đã ỉa ra rồi thì cả tông môn đành dọn cho xong. Vào chơi thử đi.
        </p>
        <div className="mt-6">
          <ButtonLink to="/quick-team" pill size="lg" className="px-8" rightIcon={<ArrowRight size={20} aria-hidden />}>
            Chia đội ngay
          </ButtonLink>
        </div>
      </Card>
      </div>

      <nav aria-label="Mục lục" className="hidden lg:block">
        <div className="sticky top-24 mt-16 rounded-card border border-line bg-surface p-4">
          <p className="text-sm font-semibold text-fg">Mục lục</p>
          <ol className="mt-3 flex flex-col gap-1">
            {TOC.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="block rounded-btn px-2 py-1 text-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </nav>
      </div>
    </article>
  )
}
