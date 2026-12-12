import { el, uiRoot } from './dom';

export interface ModalHandle { root: HTMLDivElement; body: HTMLDivElement; foot: HTMLDivElement; close: () => void }

let openCount = 0;
const listeners: ((open: boolean) => void)[] = [];
export function onModalChange(f: (open: boolean) => void) { listeners.push(f); }
export function anyModalOpen() { return openCount > 0; }
const stack: ModalHandle[] = [];
export function closeTopModal() { const m = stack[stack.length - 1]; if (m) { m.close(); return true; } return false; }

/** หน้าต่าง popup ทั่วไป (หยุดเกมชั่วคราวขณะเปิด) */
export function openModal(title: string, opts: { wide?: boolean; onClose?: () => void; closable?: boolean } = {}): ModalHandle {
  const back = el('div', 'modal-back');
  const m = el('div', `modal${opts.wide ? ' wide' : ''}`);
  const head = el('div', 'modal-head');
  head.appendChild(el('h2', '', title));
  const body = el('div', 'modal-body');
  const foot = el('div', 'modal-foot');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.remove();
    openCount--;
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    listeners.forEach((f) => f(openCount > 0));
    opts.onClose?.();
  };
  if (opts.closable !== false) {
    const x = el('button', 'modal-close', '✕');
    x.setAttribute('aria-label', 'ปิด');
    x.addEventListener('click', close);
    head.appendChild(x);
    back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  }
  m.append(head, body, foot);
  back.appendChild(m);
  uiRoot().appendChild(back);
  openCount++;
  listeners.forEach((f) => f(true));
  const handle: ModalHandle = { root: back, body, foot, close };
  stack.push(handle);
  return handle;
}
