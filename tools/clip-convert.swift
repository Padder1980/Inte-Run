// Turns one downloaded demonstration clip into the file the app plays, with Apple's own AVFoundation —
// nothing to install (ffmpeg is not on the owner's Mac). Called by tools/prepare-clips.ts, once per clip:
//
//   swift tools/clip-convert.swift <input video> <output .mp4> <output .jpg>
//
// What it does, and why (VIDEOS.md, "The technical spec"):
//  - SQUARE: the app shows every demonstration in a square frame. Video tools that cannot make square
//    (Google Flow makes 16:9 or 9:16) were asked to keep everything inside the middle square, so this
//    keeps exactly that centre square.
//  - 720 × 720, H.264, about 640 kbit/s: small enough that 77 clips are ~50 MB in the app bundle, sharp
//    enough for a 420-point-wide player on a 3x screen. "Fast start" (shouldOptimizeForNetworkUse) puts
//    the index first, so a clip starts playing before it has finished downloading.
//  - SILENT: the audio track is simply not copied. Some tools add music; the app plays clips muted
//    anyway, and a silent file is smaller.
//  - A STILL for the thumbnail, 360 × 360 JPEG, taken at the WORKING POSITION: the frame that differs
//    most from the first one (the bottom of a squat, the hold of a stretch) — the same rule the old WebP
//    stills used, so a list of exercises shows each movement at its most recognisable moment.
// Prints one line of JSON describing what it wrote, which prepare-clips.ts checks.
import AVFoundation
import CoreGraphics
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

let SIDE = 720
let POSTER_SIDE = 360
let BITRATE = 640_000

func fail(_ msg: String) -> Never {
    FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
    exit(1)
}

let args = CommandLine.arguments
guard args.count == 4 else { fail("usage: swift clip-convert.swift <in> <out.mp4> <out.jpg>") }
let inURL = URL(fileURLWithPath: args[1])
let outURL = URL(fileURLWithPath: args[2])
let posterURL = URL(fileURLWithPath: args[3])

let asset = AVURLAsset(url: inURL)
let sem = DispatchSemaphore(value: 0)
var videoTrack: AVAssetTrack?
var duration = CMTime.zero
var natural = CGSize.zero
var transform = CGAffineTransform.identity
var fps: Float = 30
var hadAudio = false
Task {
    do {
        videoTrack = try await asset.loadTracks(withMediaType: .video).first
        duration = try await asset.load(.duration)
        hadAudio = !(try await asset.loadTracks(withMediaType: .audio)).isEmpty
        if let t = videoTrack {
            natural = try await t.load(.naturalSize)
            transform = try await t.load(.preferredTransform)
            fps = try await t.load(.nominalFrameRate)
        }
    } catch { fail("cannot read \(inURL.lastPathComponent): \(error.localizedDescription)") }
    sem.signal()
}
sem.wait()
guard let track = videoTrack else { fail("\(inURL.lastPathComponent) has no video in it") }

// The picture as it is meant to be seen (a phone video can be stored sideways with a rotation).
let shown = CGRect(origin: .zero, size: natural).applying(transform)
let w = abs(shown.width), h = abs(shown.height)
let side = min(w, h)
let scale = CGFloat(SIDE) / side
// Rotate into place, move the centre square to the origin, then scale it to SIDE × SIDE.
var t = transform.concatenating(CGAffineTransform(translationX: -shown.minX, y: -shown.minY))
t = t.concatenating(CGAffineTransform(translationX: -(w - side) / 2, y: -(h - side) / 2))
t = t.concatenating(CGAffineTransform(scaleX: scale, y: scale))

let comp = AVMutableVideoComposition()
comp.renderSize = CGSize(width: SIDE, height: SIDE)
let rate = fps > 0 && fps <= 60 ? fps : 30
comp.frameDuration = CMTime(value: 1, timescale: CMTimeScale(rate.rounded()))
let instr = AVMutableVideoCompositionInstruction()
instr.timeRange = CMTimeRange(start: .zero, duration: duration)
let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
layer.setTransform(t, at: .zero)
instr.layerInstructions = [layer]
comp.instructions = [instr]

try? FileManager.default.removeItem(at: outURL)
guard let reader = try? AVAssetReader(asset: asset) else { fail("cannot open \(inURL.lastPathComponent)") }
let readOut = AVAssetReaderVideoCompositionOutput(videoTracks: [track], videoSettings: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
])
readOut.videoComposition = comp
reader.add(readOut)
guard let writer = try? AVAssetWriter(outputURL: outURL, fileType: .mp4) else { fail("cannot write \(outURL.path)") }
writer.shouldOptimizeForNetworkUse = true
let writeIn = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: SIDE,
    AVVideoHeightKey: SIDE,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: BITRATE,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: Int(rate.rounded()) * 2,
    ],
])
writeIn.expectsMediaDataInRealTime = false
writer.add(writeIn)
reader.startReading()
writer.startWriting()
writer.startSession(atSourceTime: .zero)

// Frames for choosing the still: a tiny greyscale copy of each, compared with the first.
var firstSmall: [UInt8]? = nil
var best: (diff: Double, buffer: CVPixelBuffer?) = (-1, nil)
var frames = 0
func small(_ px: CVPixelBuffer) -> [UInt8] {
    CVPixelBufferLockBaseAddress(px, .readOnly); defer { CVPixelBufferUnlockBaseAddress(px, .readOnly) }
    let bw = CVPixelBufferGetWidth(px), bh = CVPixelBufferGetHeight(px), row = CVPixelBufferGetBytesPerRow(px)
    let base = CVPixelBufferGetBaseAddress(px)!.assumingMemoryBound(to: UInt8.self)
    var out = [UInt8](repeating: 0, count: 32 * 32)
    for y in 0..<32 { for x in 0..<32 {
        let p = base + (y * bh / 32) * row + (x * bw / 32) * 4
        out[y * 32 + x] = UInt8((Int(p[0]) + Int(p[1]) * 2 + Int(p[2])) / 4)
    } }
    return out
}
let queue = DispatchQueue(label: "clip")
let done = DispatchSemaphore(value: 0)
writeIn.requestMediaDataWhenReady(on: queue) {
    while writeIn.isReadyForMoreMediaData {
        guard let sample = readOut.copyNextSampleBuffer() else {
            writeIn.markAsFinished()
            writer.finishWriting { done.signal() }
            return
        }
        if let px = CMSampleBufferGetImageBuffer(sample) {
            let s = small(px)
            if firstSmall == nil { firstSmall = s }
            var d = 0.0
            for i in 0..<s.count { d += abs(Double(s[i]) - Double(firstSmall![i])) }
            if d > best.diff { best = (d, px) }
        }
        frames += 1
        writeIn.append(sample)
    }
}
done.wait()
if writer.status != .completed { fail("could not write \(outURL.lastPathComponent): \(writer.error?.localizedDescription ?? "unknown")") }
guard let still = best.buffer else { fail("no frames in \(inURL.lastPathComponent)") }

// The still, at POSTER_SIDE, as a JPEG.
let ci = CIImage(cvPixelBuffer: still)
let ctx = CIContext()
let scaled = ci.transformed(by: CGAffineTransform(scaleX: CGFloat(POSTER_SIDE) / CGFloat(SIDE), y: CGFloat(POSTER_SIDE) / CGFloat(SIDE)))
guard let cg = ctx.createCGImage(scaled, from: CGRect(x: 0, y: 0, width: POSTER_SIDE, height: POSTER_SIDE)) else { fail("could not make the still") }
try? FileManager.default.removeItem(at: posterURL)
guard let dest = CGImageDestinationCreateWithURL(posterURL as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { fail("cannot write the still") }
CGImageDestinationAddImage(dest, cg, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
if !CGImageDestinationFinalize(dest) { fail("could not write the still") }

let bytes = (try? FileManager.default.attributesOfItem(atPath: outURL.path)[.size] as? Int) ?? 0
print("{\"in\":{\"w\":\(Int(w)),\"h\":\(Int(h)),\"seconds\":\(String(format: "%.2f", duration.seconds)),\"audio\":\(hadAudio)},\"out\":{\"side\":\(SIDE),\"frames\":\(frames),\"bytes\":\(bytes)}}")
