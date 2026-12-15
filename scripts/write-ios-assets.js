// Writes the image files the iOS app's Xcode project expects but that are
// not committed (binary files don't survive this project's tooling, see
// scripts/write-icons.js):
//
//   ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png  1024x1024
//   ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png  2732x2732
//
// Without them Xcode archives an app with no icon, and App Store Connect
// refuses the upload ("Missing required icon file").
//
// If you have your own designed icon, save it as
// store-assets/appstore-icon-1024.png (1024x1024, square, no transparency)
// and it is used as-is. Otherwise Advance's red "A" on a near-black
// background (the icon Andre shipped in build 2) is drawn from code.
//
// Existing files are left alone unless you pass --force, so a designed icon
// you put in Xcode yourself is never overwritten.
//
// Run with: npm run ios:assets
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const ROOT = path.join(__dirname, '..')
const FORCE = process.argv.includes('--force')

// Colours and shape traced from the red "A" icon in Advance's build 2.
const BG = [0x10, 0x0a, 0x0b] // near-black
const FG = [0xd6, 0x20, 0x30] // Advance red

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodePng(size, raw) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB, no alpha (App Store icons must not have transparency)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// The bold, flat-topped "A", on a 120-unit grid (traced from build 2's
// icon): an outer outline with a triangular counter cut out of it.
const A_OUTER = [
  [52, 35], [68, 35], [85.5, 86], [72.5, 86], [69.5, 77.5],
  [49.5, 77.5], [46.5, 86], [34, 86],
]
const A_COUNTER = [[59.75, 48.5], [66.5, 67.5], [53, 67.5]]
const A_CENTER = [59.75, 60.5]
const A_HEIGHT = 51 // units, top of the A to its feet

function inPolygon(x, y, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

// Draws the "A" centred on a square canvas. glyphFrac is the letter's height
// as a share of the canvas. Edges are anti-aliased with 4x4 supersampling.
function renderLetterA(size, glyphFrac) {
  const unit = (size * glyphFrac) / A_HEIGHT
  const toUnits = (v, axis) => (v - size / 2) / unit + A_CENTER[axis]
  const half = (A_HEIGHT / 2 + 2) * unit
  const minX = Math.max(0, Math.floor(size / 2 - half * 1.1))
  const maxX = Math.min(size - 1, Math.ceil(size / 2 + half * 1.1))
  const minY = Math.max(0, Math.floor(size / 2 - half))
  const maxY = Math.min(size - 1, Math.ceil(size / 2 + half))
  const SS = 4

  const rowLen = 1 + size * 3
  const raw = Buffer.alloc(size * rowLen)
  for (let y = 0; y < size; y++) {
    const rowStart = y * rowLen
    for (let x = 0; x < size; x++) {
      const p = rowStart + 1 + x * 3
      raw[p] = BG[0]
      raw[p + 1] = BG[1]
      raw[p + 2] = BG[2]
    }
    if (y < minY || y > maxY) continue
    for (let x = minX; x <= maxX; x++) {
      let hits = 0
      for (let sy = 0; sy < SS; sy++) {
        const uy = toUnits(y + (sy + 0.5) / SS, 1)
        for (let sx = 0; sx < SS; sx++) {
          const ux = toUnits(x + (sx + 0.5) / SS, 0)
          if (inPolygon(ux, uy, A_OUTER) && !inPolygon(ux, uy, A_COUNTER)) hits++
        }
      }
      if (!hits) continue
      const a = hits / (SS * SS)
      const p = rowStart + 1 + x * 3
      for (let c = 0; c < 3; c++) raw[p + c] = Math.round(BG[c] + (FG[c] - BG[c]) * a)
    }
  }
  return encodePng(size, raw)
}

function write(relPath, makeBuffer) {
  const full = path.join(ROOT, relPath)
  if (!FORCE && fs.existsSync(full)) {
    console.log('kept', relPath, '(already there; pass --force to replace)')
    return
  }
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, makeBuffer())
  console.log('wrote', relPath)
}

const ASSETS = 'ios/App/App/Assets.xcassets'
const customIcon = path.join(ROOT, 'store-assets/appstore-icon-1024.png')

write(`${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`, () =>
  fs.existsSync(customIcon) ? fs.readFileSync(customIcon) : renderLetterA(1024, A_HEIGHT / 120),
)

let splash
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  const customSplash = path.join(ROOT, 'store-assets/splash-2732.png')
  write(`${ASSETS}/Splash.imageset/${name}`, () =>
    fs.existsSync(customSplash) ? fs.readFileSync(customSplash) : (splash = splash || renderLetterA(2732, 0.09)),
  )
}
