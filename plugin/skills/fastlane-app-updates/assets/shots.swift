// Makes App Store pictures: a caption above each iPhone screenshot, in the sizes Apple asks for.
// captures/ holds the screenshots in the order you took them, and captions.txt one caption per line in the same order.
// "fastlane shots" runs this from the fastlane folder. It sends nothing.
import AppKit
import SwiftUI

let sizes = [CGSize(width: 1320, height: 2868), CGSize(width: 1206, height: 2622)]
let files = FileManager.default
let output = "screenshots/en-US"

func stop(_ reason: String) -> Never {
  print("Error: \(reason)")
  exit(1)
}

func color(_ hex: String) -> NSColor? {
  guard hex.count == 7, let value = Int(hex.dropFirst(), radix: 16) else { return nil }
  return NSColor(srgbRed: CGFloat(value >> 16) / 255, green: CGFloat(value >> 8 & 255) / 255, blue: CGFloat(value & 255) / 255, alpha: 1)
}

let captures = ((try? files.contentsOfDirectory(atPath: "captures")) ?? [])
  .filter { ["png", "jpg", "jpeg", "heic"].contains(($0 as NSString).pathExtension.lowercased()) }
  .sorted { $0.localizedStandardCompare($1) == .orderedAscending }
let captions = ((try? String(contentsOfFile: "captures/captions.txt", encoding: .utf8)) ?? "")
  .split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
if captures.isEmpty { stop("Put your iPhone screenshots in fastlane/captures first.") }
if captures.count > 10 { stop("Apple allows 10 pictures, and fastlane/captures has \(captures.count).") }
if captures.count > captions.count { stop("There are \(captures.count) screenshots but \(captions.count) captions in fastlane/captures/captions.txt.") }

let brand = files.contents(atPath: "../brand.json").flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
let palette = (brand?["palette"] as? [String: [String: String]])?["light"]
let paper = color(palette?["accent"] ?? (brand?["accent"] as? String) ?? "") ?? color("#F7F8F6")!
let light = 0.299 * paper.redComponent + 0.587 * paper.greenComponent + 0.114 * paper.blueComponent > 0.5
let ink = color(palette?["onAccent"] ?? "") ?? color(light ? "#14181C" : "#FFFFFF")!

struct Picture: View {
  let shot: NSImage, caption: String, size: CGSize

  var body: some View {
    let unit = size.width / 1320
    let height = size.height * 0.785
    let width = height * shot.size.width / shot.size.height
    let corner = width * 0.13
    VStack(spacing: 0) {
      Text(caption)
        .font(.system(size: 104 * unit, weight: .bold)).tracking(-2 * unit)
        .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.6)
        .foregroundStyle(Color(nsColor: ink))
        .frame(width: size.width * 0.86).frame(maxHeight: .infinity)
      Image(nsImage: shot).resizable().frame(width: width, height: height)
        .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
        .padding(16 * unit)
        .background(Color.black, in: RoundedRectangle(cornerRadius: corner + 16 * unit, style: .continuous))
        .padding(.bottom, 90 * unit)
    }
    .frame(width: size.width, height: size.height).background(Color(nsColor: paper))
  }
}

@MainActor func draw(_ shot: NSImage, _ caption: String, _ size: CGSize) -> Data? {
  let renderer = ImageRenderer(content: Picture(shot: shot, caption: caption, size: size))
  renderer.isOpaque = true // Apple refuses pictures with transparency.
  return renderer.cgImage.flatMap { NSBitmapImageRep(cgImage: $0).representation(using: .png, properties: [:]) }
}

var pictures: [(name: String, data: Data)] = []
for (index, capture) in captures.enumerated() {
  // Read the pixels, not the size in points.
  guard let image = NSImage(contentsOfFile: "captures/\(capture)"), let pixels = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { stop("\(capture) can't be opened.") }
  let ratio = Double(pixels.width) / Double(pixels.height)
  if pixels.width < 1100 || ratio < 0.45 || ratio > 0.47 { stop("\(capture) is \(pixels.width) x \(pixels.height). Use a full, upright screenshot from an iPhone with a Dynamic Island or a notch.") }
  let shot = NSImage(cgImage: pixels, size: CGSize(width: pixels.width, height: pixels.height))
  for size in sizes {
    guard let data = MainActor.assumeIsolated({ draw(shot, captions[index], size) }) else { stop("\(capture) can't be drawn.") }
    pictures.append((String(format: "%.0f-%02d.png", size.width, index + 1), data))
  }
}

// Everything worked, so replace the last set. Other files in the folder stay.
try files.createDirectory(atPath: output, withIntermediateDirectories: true)
for old in try files.contentsOfDirectory(atPath: output) where old.range(of: #"^(1320|1206)-\d\d\.png$"#, options: .regularExpression) != nil { try files.removeItem(atPath: "\(output)/\(old)") }
for picture in pictures { try picture.data.write(to: URL(fileURLWithPath: "\(output)/\(picture.name)")) }
print("Made \(pictures.count) pictures from \(captures.count) screenshots in fastlane/\(output).")
