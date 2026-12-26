/**
 * Client-side Discrete Extended Kalman Filter (EKF) for browser GNSS smoothing
 * and 3-sigma multipath/spoofing outlier jump rejection (GISTALL Eq. 1-5).
 */

export interface ClientEkfFix {
  latitude: number
  longitude: number
  rejectedJump: boolean
  uncertaintyMeters: number
}

export class BrowserEkfSmoother {
  private originLat: number | null = null
  private originLng: number | null = null
  private x = [0, 0, 0, 0] // [px, py, vx, vy]
  private p = [
    [225, 0, 0, 0],
    [0, 225, 0, 0],
    [0, 0, 64, 0],
    [0, 0, 0, 64],
  ]
  private lastTs = 0
  private consecutiveRejects = 0

  public update(lat: number, lng: number, accuracyMeters = 15): ClientEkfFix {
    const now = Date.now()
    if (this.originLat === null || this.originLng === null) {
      this.originLat = lat
      this.originLng = lng
      this.lastTs = now
      const sig = Math.max(4, accuracyMeters)
      this.p[0][0] = sig * sig
      this.p[1][1] = sig * sig
      return {
        latitude: lat,
        longitude: lng,
        rejectedJump: false,
        uncertaintyMeters: Math.round(sig),
      }
    }

    const dt = Math.max(0.5, Math.min(15, (now - this.lastTs) / 1000))
    this.lastTs = now

    const R_EARTH = 6_371_000
    const cosLat = Math.max(1e-6, Math.cos((this.originLat * Math.PI) / 180))
    const mx = ((lng - this.originLng) * Math.PI / 180) * R_EARTH * cosLat
    const my = ((lat - this.originLat) * Math.PI / 180) * R_EARTH

    // State prediction: x_{k|k-1} = A * x_{k-1|k-1}
    const px = this.x[0] + dt * this.x[2]
    const py = this.x[1] + dt * this.x[3]
    const vx = 0.94 * this.x[2]
    const vy = 0.94 * this.x[3]

    const qPos = 1.4 * dt * dt
    const qVel = 1.6 * dt
    const p00 = this.p[0][0] + dt * (this.p[2][0] + this.p[0][2]) + dt * dt * this.p[2][2] + qPos
    const p11 = this.p[1][1] + dt * (this.p[3][1] + this.p[1][3]) + dt * dt * this.p[3][3] + qPos
    const p22 = 0.88 * this.p[2][2] + qVel
    const p33 = 0.88 * this.p[3][3] + qVel

    const sigma = Math.max(4, Math.min(80, accuracyMeters))
    const rVar = sigma * sigma
    const s00 = p00 + rVar
    const s11 = p11 + rVar
    const innovX = mx - px
    const innovY = my - py
    const mahalSq = (innovX * innovX) / s00 + (innovY * innovY) / s11

    if (mahalSq > 9.0 && this.consecutiveRejects < 2) {
      this.consecutiveRejects += 1
      this.x = [px, py, vx, vy]
      this.p[0][0] = p00
      this.p[1][1] = p11
      return {
        latitude: Number((this.originLat + (py / R_EARTH) * (180 / Math.PI)).toFixed(6)),
        longitude: Number((this.originLng + (px / (R_EARTH * cosLat)) * (180 / Math.PI)).toFixed(6)),
        rejectedJump: true,
        uncertaintyMeters: Math.round(Math.sqrt(p00 + p11)),
      }
    }

    this.consecutiveRejects = 0
    const k0 = p00 / s00
    const k1 = p11 / s11
    const kvx = (this.p[2][0] + dt * this.p[2][2]) / s00
    const kvy = (this.p[3][1] + dt * this.p[3][3]) / s11

    this.x = [px + k0 * innovX, py + k1 * innovY, vx + kvx * innovX, vy + kvy * innovY]
    this.p[0][0] = (1 - k0) * p00
    this.p[1][1] = (1 - k1) * p11
    this.p[2][2] = Math.max(1, p22 - kvx * (this.p[0][2] + dt * this.p[2][2]))
    this.p[3][3] = Math.max(1, p33 - kvy * (this.p[1][3] + dt * this.p[3][3]))

    const outLat = this.originLat + (this.x[1] / R_EARTH) * (180 / Math.PI)
    const outLng = this.originLng + (this.x[0] / (R_EARTH * cosLat)) * (180 / Math.PI)
    return {
      latitude: Number(outLat.toFixed(6)),
      longitude: Number(outLng.toFixed(6)),
      rejectedJump: false,
      uncertaintyMeters: Math.round(Math.sqrt(this.p[0][0] + this.p[1][1])),
    }
  }
}
