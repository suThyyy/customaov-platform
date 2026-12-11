// Khung dùng chung: thanh duyệt, TopNav, BottomNav, hộp thoại, toast.
// mountShell({ page: 'community' | 'room' | 'quick', controls: [{ id, label, options: [[value, text]], value, onChange }], onReset })
// trả về { main, setMe, setControl, toast, confirm }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Ô chọn thể thức. attr: gắn data-attr lên nút (phòng); radioName: dùng radio thật (form tạo kèo).
function formatPicker(current, { attr, radioName }) {
  const pick = (mode, cls, body) => radioName
    ? `<label class="${cls}"><input type="radio" name="${radioName}" value="${mode}" ${current === mode ? 'checked' : ''}>${body}</label>`
    : `<button type="button" role="radio" class="${cls}" ${attr}="${mode}" aria-checked="${current === mode}">${body}</button>`
  return `<div class="fmt pick" role="radiogroup" aria-label="Thể thức">
    ${pick('single', 'fmt-card', '<strong>Từng ván</strong><span>Mỗi ván tính riêng, đổi người sau mỗi ván.</span>')}
    <div class="fmt-card fmt-series"><strong>Đấu loạt</strong><span>Cộng tỷ số, đội đủ số ván thắng trước sẽ thắng.</span>
      <div class="fmt-bo">${[['bo3', 'BO3', 2], ['bo5', 'BO5', 3], ['bo7', 'BO7', 4]].map(([m, l, n]) => pick(m, 'fmt-opt', `<strong>${l}</strong><span>Thắng ${n}</span>`)).join('')}</div>
    </div>
  </div>`
}

// Breadcrumb. parents: [[tên, 'href="..."' hoặc 'data-action="..."']]. Điện thoại chỉ hiện cấp cha gần nhất.
function crumbs(parents, current) {
  return `<nav class="crumbs" aria-label="Đường dẫn"><ol>${parents.map(([label, attrs]) => {
    const tag = attrs.startsWith('href=') ? 'a' : 'button'
    return `<li><${tag} ${tag === 'button' ? 'type="button" ' : ''}${attrs}>${esc(label)}</${tag}></li>`
  }).join('')}<li aria-current="page" title="${esc(current)}">${esc(current)}</li></ol></nav>`
}

// Nút Mở Liên Quân, chỉ hiện trên điện thoại. ngame1137 là scheme khai báo trong bản Android 1.64.1.14.
// iPhone chưa xác minh scheme nên mở trang App Store. Máy tính không có game: chỉ báo toast khi xem thử khổ điện thoại.
function openGameButton(cls, label = 'Mở Liên Quân') {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  const play = encodeURIComponent('https://play.google.com/store/apps/details?id=com.garena.game.kgvn')
  const href = /Android/.test(ua) ? `intent://open#Intent;scheme=ngame1137;package=com.garena.game.kgvn;S.browser_fallback_url=${play};end`
    : ios ? 'https://apps.apple.com/vn/app/id1150288115' : ''
  return href
    ? `<a class="btn ${cls} only-phone" href="${href}" target="_blank" rel="noopener" data-open-game>${esc(label)}</a>`
    : `<button type="button" class="btn ${cls} only-phone" data-open-game>${esc(label)}</button>`
}

// Sao chép ngay trong cú bấm: nút Sao chép ID và mở game rời trang liền sau đó nên không chờ Clipboard API trước.
async function copyText(text) {
  const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
  t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
  const focused = document.activeElement
  document.body.append(t); t.select(); t.setSelectionRange(0, text.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch {}
  t.remove(); focused?.focus?.({ preventScroll: true })
  if (ok) return true
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

function mountShell({ page, controls = [], onReset, wide = false }) {
  const nav = [['Trang chủ', '', ''], ['Chia đội', 'quick', 'quick.html'], ['Phòng', 'room', 'room.html'], ['Giải đấu', '', ''], ['Cộng đồng', 'community', 'community.html']]
  const links = nav.map(([label, id, href]) => `<a ${href ? `href="${href}"` : 'aria-disabled="true"'} ${id && id === page ? 'aria-current="page"' : ''}>${label}</a>`).join('')
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="review" role="region" aria-label="Công cụ duyệt mock">
      <strong>Mock duyệt luồng</strong>
      ${controls.map((c) => `<label>${esc(c.label)}<select id="ctl-${c.id}">${c.options.map(([v, t]) => `<option value="${esc(v)}" ${v === c.value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}
      <button type="button" id="ctl-mobile" aria-pressed="false">Mobile 390</button>
      <button type="button" id="ctl-reset">Làm lại từ đầu</button>
    </div>
    <div class="app">
      <header class="topnav"><a class="brand" href="community.html">Đấu Trường Lập Đội</a><nav aria-label="Điều hướng chính">${links}</nav><span class="me" id="me"></span></header>
      <main class="page ${wide ? 'wide' : ''}" id="main" tabindex="-1"></main>
      <nav class="bottomnav" aria-label="Điều hướng di động">${links}</nav>
    </div>`)
  const $ = (s) => document.querySelector(s)
  controls.forEach((c) => $(`#ctl-${c.id}`).addEventListener('change', (e) => c.onChange(e.target.value)))
  $('#ctl-mobile').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', String($('.app').classList.toggle('is-mobile'))))
  $('#ctl-reset').addEventListener('click', () => onReset && onReset())
  let timer
  return {
    main: $('#main'),
    setMe: (name) => { $('#me').innerHTML = name ? `<span class="avatar" aria-hidden="true">${esc(name[0])}</span>${esc(name)}` : '<button type="button" class="btn outline">Đăng nhập</button>' },
    setControl: (id, value) => { $(`#ctl-${id}`).value = value },
    toast(message) {
      $('.toast')?.remove(); clearTimeout(timer)
      const el = Object.assign(document.createElement('div'), { className: 'toast', textContent: message }); el.setAttribute('role', 'status')
      document.body.append(el); timer = setTimeout(() => el.remove(), 3000)
    },
    confirm: ({ title, text, action, danger }) => new Promise((resolve) => {
      const d = document.createElement('dialog')
      d.innerHTML = `<form method="dialog" class="stack"><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" value="no">${action.startsWith('Hủy') ? 'Quay lại' : 'Hủy'}</button><button class="btn ${danger ? 'outline danger' : 'primary'}" value="yes">${esc(action)}</button></div></form>`
      d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove() })
      document.body.append(d); d.showModal()
    }),
  }
}
