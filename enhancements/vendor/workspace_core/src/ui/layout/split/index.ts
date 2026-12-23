import './index.scss'
import { WorkspaceParent } from '../workspace-parent'
import type { WorkspaceNode } from '../workspace-node'


export type Direction = 'horizontal' | 'vertical'

export class WorkspaceSplit extends WorkspaceParent {

  type = 'split'

  private sizes: number[] = []
  private cancel_resize?: () => void

  constructor(public direction: Direction) {
    super()

    $(this.containerEl).addClass('typ-workspace-split')
    this.setDirection(direction)
  }

  setDirection(direction: Direction) {
    this.cancel_resize?.()
    this.direction = direction
    $(this.containerEl)
      .removeClass(['mod-horizontal', 'mod-vertical'])
      .addClass(`mod-${direction}`)
  }

  insertChild(index: number, child: WorkspaceNode): void {
    this.cancel_resize?.()
    const prevChild = this.children[index - 1] ?? this.children[index]
    const prevSizeIdx = this.children.findIndex(c => c === prevChild)

    super.insertChild(index, child)

    if (this.children.length === 1) {
      this.sizes.push(1)
    }
    else {
      const avgWidth = this.sizes[prevSizeIdx] / 2
      this.sizes[prevSizeIdx] = avgWidth
      this.sizes.splice(index, 0, avgWidth)
    }
    this.updatePaneSizes()
  }

  protected _insertChildEl(index: number, child: WorkspaceNode) {
    this.containerEl.insertBefore(child.containerEl, this.containerEl.children[index + 1])
  }

  removeChild(child: WorkspaceNode) {
    const removed_index = this.children.indexOf(child)
    if (removed_index < 0) return
    this.cancel_resize?.()
    const [released_size] = this.sizes.splice(removed_index, 1)
    super.removeChild(child)

    if (this.children.length) {
      const shared_size = released_size / this.children.length
      this.sizes = this.sizes.map(size => size + shared_size)
      this.updatePaneSizes()
    }

    if (this.children.length === 1) {
      this.parent?.replaceChild(this, this.children[0])
    }
  }

  replaceChild(previous: WorkspaceNode, next: WorkspaceNode) {
    if (!this.children.includes(previous)) return
    this.cancel_resize?.()
    super.replaceChild(previous, next)
    // After expanding or collapsing nested split view, new nodes continue to occupy the original share of the parent split view.
    this.updatePaneSizes()
  }

  setParent(parent: WorkspaceParent | null) {
    if (parent !== this.parent) this.cancel_resize?.()
    super.setParent(parent)
  }

  onChildResizeStart(child: WorkspaceNode, event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return
    const right = process.env.IS_DEV
      ? this.children.findIndex(node => node.containerEl === child.containerEl)
      : this.children.indexOf(child)
    if (right <= 0 || !child.resizeHandleEl.isConnected) return

    this.cancel_resize?.()
    const left = right - 1
    const vertical = this.direction === 'vertical'
    const extent = vertical ? 'width' : 'height'
    const axis = vertical ? 'clientX' : 'clientY'
    const origin = event[axis]
    const initial = this.sizes[left]
    const pair_size = initial + this.sizes[right]
    const pair_pixels = this.children[left].containerEl.getBoundingClientRect()[extent]
      + this.children[right].containerEl.getBoundingClientRect()[extent]
    if (pair_pixels <= 0) return

    // Resize in the original pair's coordinate system, preserving all other shares.
    const weight_per_pixel = pair_size / pair_pixels
    const minimum = Math.min(120 * weight_per_pixel, pair_size / 2)
    const handle = child.resizeHandleEl
    const pointer_id = event.pointerId
    const events = new AbortController()
    const { signal } = events
    let frame = 0
    let position = origin
    const cancel = () => {
      events.abort()
      cancelAnimationFrame(frame)
      this.cancel_resize = undefined
      if (handle.hasPointerCapture(pointer_id)) handle.releasePointerCapture(pointer_id)
    }
    const apply = () => {
      frame = 0
      if (!handle.isConnected) return cancel()
      const desired = initial + (position - origin) * weight_per_pixel
      const next = Math.max(minimum, Math.min(pair_size - minimum, desired))
      if (next === this.sizes[left]) return
      this.sizes[left] = next
      this.sizes[right] = pair_size - next
      this.updatePaneSizes(left, right + 1)
    }
    const finish = () => {
      if (frame) {
        cancelAnimationFrame(frame)
        apply()
      }
      cancel()
    }

    event.preventDefault()
    this.cancel_resize = cancel
    try { handle.setPointerCapture(pointer_id) } catch { /* Document listeners also handle uncaptured input. */ }
    document.dispatchEvent(new CustomEvent('typora-code:layout-resize', {detail:signal}))
    const capture = { capture: true, signal }
    document.addEventListener('pointermove', input => {
      if (input.pointerId !== pointer_id) return
      if (!(input.buttons & 1)) return cancel()
      position = input[axis]
      if (!frame) frame = requestAnimationFrame(apply)
    }, capture)
    document.addEventListener('pointerup', input => {
      if (input.pointerId !== pointer_id) return
      if (input[axis] !== position) {
        position = input[axis]
        if (!frame) apply()
      }
      finish()
    }, capture)
    const interrupted = (input: PointerEvent) => { if (input.pointerId === pointer_id) cancel() }
    document.addEventListener('pointercancel', interrupted, capture)
    handle.addEventListener('lostpointercapture', interrupted, { signal })
    window.addEventListener('blur', finish, { signal })
    window.addEventListener('pagehide', cancel, { signal })
  }

  private updatePaneSizes(start = 0, end = this.children.length) {
    for (let i = start; i < end; i++) {
      this.children[i].containerEl.style.flex = `0 0 ${this.sizes[i] * 100}%`
    }
  }
}
