// Shared continuous controls and edge-triggered actions for mouse, keys and touch.
export class Controls {
  keys = new Set<string>()
  private fireAt = Infinity
  private tapPending = false
  aiming = false
  toggleAim = false
  x = 0
  z = 0
  reset() {
    this.keys.clear()
    this.cancelFire()
    this.aiming = false
    this.x = this.z = 0
  }
  beginFire(now: number) {
    this.fireAt = now
    this.tapPending = true
  }
  cancelFire() {
    this.fireAt = Infinity
    this.tapPending = false
  }
  // Catch-up ticks before the press must not replay the new input.
  consumeFire(tickTime: number) {
    if (tickTime < this.fireAt) return false
    const fire = this.tapPending || this.keys.has('KeyF') || this.keys.has('Mouse0')
    this.tapPending = false
    return fire
  }
  focus(pressed: boolean, toggle = this.toggleAim) {
    if (toggle) {
      if (pressed) this.aiming = !this.aiming
    } else this.aiming = pressed
  }
  move() {
    const k = this.keys
    const x = this.x + Number(k.has('KeyD')) - Number(k.has('KeyA'))
    const z = this.z + Number(k.has('KeyS')) - Number(k.has('KeyW'))
    const len = Math.max(1, Math.hypot(x, z))
    return { x: x / len, z: z / len }
  }
}
