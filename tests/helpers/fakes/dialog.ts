/**
 * jsdom has <dialog> and the popover attribute, but not their methods. These behave as
 * browsers do for what the app uses. Installed once per test file by setup-dom.ts.
 *
 * - showModal sets `open`, close clears it and fires a "close" event, and Escape closes it.
 * - showPopover, hidePopover and togglePopover set and clear a `data-popover-open` attribute,
 *   which tests can check, and a button with `popovertarget` toggles its popover on click.
 */
export function installDialog(): void {
  const proto = HTMLDialogElement.prototype as HTMLDialogElement & { __faked?: boolean }
  if (proto.__faked) return
  proto.__faked = true
  proto.showModal = function (this: HTMLDialogElement) {
    if (this.open) return
    this.setAttribute('open', '')
    this.addEventListener('keydown', escapeCloses)
  }
  proto.show = proto.showModal
  proto.close = function (this: HTMLDialogElement) {
    if (!this.open) return
    this.removeAttribute('open')
    this.removeEventListener('keydown', escapeCloses)
    this.dispatchEvent(new Event('close'))
  }

  const el = HTMLElement.prototype
  el.showPopover = function (this: HTMLElement) {
    this.setAttribute('data-popover-open', '')
  }
  el.hidePopover = function (this: HTMLElement) {
    this.removeAttribute('data-popover-open')
  }
  el.togglePopover = function (this: HTMLElement) {
    const open = !this.hasAttribute('data-popover-open')
    if (open) this.showPopover()
    else this.hidePopover()
    return open
  }
  document.addEventListener('click', (e) => {
    const target = (e.target as Element | null)?.closest?.('[popovertarget]')
    const popover = target && document.getElementById(target.getAttribute('popovertarget')!)
    popover?.togglePopover()
  })
}

function escapeCloses(this: HTMLDialogElement, e: KeyboardEvent) {
  if (e.key === 'Escape') this.close()
}
