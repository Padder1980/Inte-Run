// R5 (PLAN.md Track R, 2026-12-04) — reads barcodes with Apple's Vision framework, the reader iPhones use, so the
// app's Code 128 (src/barcode/code128.ts) is checked by something that is NOT our own table.
//
//   swift tools/scan-barcode.swift screen-shots/parkrun-barcode-light.png …   # pictures: prints what each one says
//   node -e '…print "TEXT|x,w;x,w;…|width" per line from RC.code128Bars…' | swift tools/scan-barcode.swift
//                                                                            # bar lists: draws each, prints OK/FAIL
// macOS only; not part of npm run verify (the suite runs on any machine). notes/plan-setup-wizard.md, R5.
import Foundation
import Vision
import CoreGraphics

func scan(_ img: CGImage) -> [String] {
  let req = VNDetectBarcodesRequest()
  try! VNImageRequestHandler(cgImage: img).perform([req])
  return (req.results ?? []).map { "\($0.symbology.rawValue)=\($0.payloadStringValue ?? "?")" }
}

let files = Array(CommandLine.arguments.dropFirst())
if !files.isEmpty {
  for path in files {
    let req = VNDetectBarcodesRequest()
    try! VNImageRequestHandler(url: URL(fileURLWithPath: path)).perform([req])
    print((path as NSString).lastPathComponent, (req.results ?? []).map { "\($0.symbology.rawValue)=\($0.payloadStringValue ?? "?")" })
  }
} else {
  while let line = readLine() {
    let p = line.split(separator: "|", omittingEmptySubsequences: false)
    let text = String(p[0]); let width = Int(p[2])!
    let scale = 4, h = 200, W = width * scale
    let ctx = CGContext(data: nil, width: W, height: h, bitsPerComponent: 8, bytesPerRow: W,
                        space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
    ctx.setFillColor(gray: 1, alpha: 1); ctx.fill(CGRect(x: 0, y: 0, width: W, height: h))
    ctx.setFillColor(gray: 0, alpha: 1)
    for b in p[1].split(separator: ";") {
      let xw = b.split(separator: ",")
      ctx.fill(CGRect(x: Int(xw[0])! * scale, y: 0, width: Int(xw[1])! * scale, height: h))
    }
    let r = scan(ctx.makeImage()!)
    print(text, "->", r.joined(separator: " "), r.contains { $0 == "VNBarcodeSymbologyCode128=" + text } ? "OK" : "FAIL")
  }
}
