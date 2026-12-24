import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

const noop = () => {}
beforeEach(() => { vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList) })
afterEach(() => { vi.restoreAllMocks() })

const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey })

it('giữ Tab trong hộp thoại ở cả hai đầu và kéo focus lạc về', () => {
  render(<><button>Ngoài</button><Modal open onClose={noop} title="Mẫu"><input aria-label="Tên" /><button>Lưu</button><button disabled>Khoá</button></Modal></>)
  const close = screen.getByRole('button', { name: 'Đóng' }), save = screen.getByRole('button', { name: 'Lưu' })
  save.focus(); tab(); expect(document.activeElement).toBe(close)
  tab(true); expect(document.activeElement).toBe(save)
  screen.getByLabelText('Tên').focus(); expect(tab()).toBe(true)
  save.blur(); screen.getByText('Ngoài').focus(); tab(); expect(document.activeElement).toBe(close)
})

it('không giành focus của hộp thoại mở chồng lên', () => {
  render(<><Modal open onClose={noop} title="Dưới"><button>Dưới</button></Modal><Modal open onClose={noop} title="Trên"><button>Giữa</button><button>Trên</button></Modal></>)
  const middle = screen.getByRole('button', { name: 'Giữa' })
  middle.focus(); expect(tab()).toBe(true); expect(document.activeElement).toBe(middle)
})
