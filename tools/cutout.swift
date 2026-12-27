// Lifts the main person out of each photo and crops to head and shoulders.
// Used by build-photos.mjs. Needs macOS 14 or later.
//   cutout <folder for the results> <photos...>
import Foundation
import Vision
import CoreImage
import AppKit
let ctx = CIContext()
let args = CommandLine.arguments
let out = args[1]
for path in args.dropFirst(2) {
  autoreleasepool {
    let id = URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent
    guard let img = CIImage(contentsOf: URL(fileURLWithPath: path), options: [.applyOrientationProperty: true]) else { print(id, "unreadable"); return }
    let h = VNImageRequestHandler(ciImage: img)
    let faces = VNDetectFaceRectanglesRequest(), fg = VNGenerateForegroundInstanceMaskRequest()
    try? h.perform([faces]); try? h.perform([fg])
    let W = img.extent.width, H = img.extent.height
    let fs = (faces.results ?? []).sorted { $0.boundingBox.height > $1.boundingBox.height }
    var b = CGRect.zero
    if let f = fs.first {
      b = CGRect(x: f.boundingBox.minX*W, y: f.boundingBox.minY*H, width: f.boundingBox.width*W, height: f.boundingBox.height*H)
    } else {
      // Helmets and profiles: find the head from the body's pose.
      let pose = VNDetectHumanBodyPoseRequest()
      try? h.perform([pose])
      let heads: [CGRect] = (pose.results ?? []).compactMap { o in
        guard let neck = try? o.recognizedPoint(.neck), neck.confidence > 0.3 else { return nil }
        let names: [VNHumanBodyPoseObservation.JointName] = [.nose, .leftEye, .rightEye, .leftEar, .rightEar]
        let pts = names.compactMap { try? o.recognizedPoint($0) }.filter { $0.confidence > 0.25 }
        guard !pts.isEmpty else { return nil }
        let x = pts.map { $0.location.x }.reduce(0, +) / CGFloat(pts.count) * W, y = pts.map { $0.location.y }.reduce(0, +) / CGFloat(pts.count) * H
        let s = hypot(x - neck.location.x*W, y - neck.location.y*H) * 1.15
        return CGRect(x: x - s/2, y: y - s*0.55, width: s, height: s)
      }
      guard let best = heads.max(by: { $0.height < $1.height }), best.height > 20 else { print(id, "noface"); return }
      b = best
    }
    guard let m = fg.results?.first else { print(id, "nomask"); return }
    // the instance under the face
    var pick = m.allInstances
    let px = m.instanceMask
    CVPixelBufferLockBaseAddress(px, .readOnly)
    let mw = CVPixelBufferGetWidth(px), mh = CVPixelBufferGetHeight(px), bpr = CVPixelBufferGetBytesPerRow(px)
    let base = CVPixelBufferGetBaseAddress(px)!.assumingMemoryBound(to: UInt8.self)
    let v = base[min(mh-1, Int((1 - b.midY/H)*CGFloat(mh)))*bpr + min(mw-1, Int(b.midX/W*CGFloat(mw)))]
    CVPixelBufferUnlockBaseAddress(px, .readOnly)
    if v > 0 { pick = IndexSet(integer: Int(v)) } else { print(id, "facemissesmask"); return }
    guard let mask = try? m.generateScaledMaskForImage(forInstances: pick, from: h) else { print(id, "nomask"); return }
    let cut = img.applyingFilter("CIBlendWithMask", parameters: ["inputMaskImage": CIImage(cvPixelBuffer: mask), "inputBackgroundImage": CIImage.empty()])
    let side = b.height * 2.9
    // Never below the bottom of the photo, so nobody floats.
    let crop = CGRect(x: b.midX - side/2, y: max(0, b.midY - side*0.57), width: side, height: side)
    let S: CGFloat = 480
    let t = cut.transformed(by: CGAffineTransform(translationX: -crop.minX, y: -crop.minY)).transformed(by: CGAffineTransform(scaleX: S/side, y: S/side))
    guard let cg = ctx.createCGImage(t, from: CGRect(x: 0, y: 0, width: S, height: S)) else { print(id, "norender"); return }
    try? NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out + "/" + id + ".png"))
    print(id, "ok", Int(b.height), fs.count, String(format: "%.2f", (fs.first?.yaw?.doubleValue ?? 9)))
  }
}
