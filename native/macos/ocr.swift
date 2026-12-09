import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

private let maxIncomingMessageBytes = min(64 * 1024 * 1024, 8 * 1024 * 1024 + 1024)
private let maxOutgoingMessageBytes = 1024 * 1024
private let maxImageBytes = 6 * 1024 * 1024
private let maxTextLength = 2000
private let languages = ["zh-Hans", "zh-Hant", "ja", "en"]

private struct Request: Decodable {
    let type: String
    let image: String?
    let language: String?
}

private struct Reply: Encodable {
    let ok: Bool
    var text: String? = nil
}

private func readExactly(_ count: Int) throws -> Data? {
    var data = Data()
    while data.count < count {
        guard let chunk = try FileHandle.standardInput.read(upToCount: count - data.count), !chunk.isEmpty else {
            return nil
        }
        data.append(chunk)
    }
    return data
}

private func readRequest() throws -> Request? {
    guard let header = try readExactly(4) else { return nil }
    let size = header.enumerated().reduce(0) { $0 | Int($1.element) << ($1.offset * 8) }
    guard size > 0, size <= maxIncomingMessageBytes, let data = try readExactly(size) else { return nil }
    return try JSONDecoder().decode(Request.self, from: data)
}

private func writeReply(_ reply: Reply) throws {
    let body = try JSONEncoder().encode(reply)
    guard body.count <= maxOutgoingMessageBytes else { return }
    var size = UInt32(body.count).littleEndian
    try FileHandle.standardOutput.write(contentsOf: withUnsafeBytes(of: &size) { Data($0) })
    try FileHandle.standardOutput.write(contentsOf: body)
}

private func recognize(_ message: Request) throws -> Reply {
    guard let encoded = message.image,
          let data = Data(base64Encoded: encoded), !data.isEmpty, data.count <= maxImageBytes,
          let input = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
          let identifier = CGImageSourceGetType(input) as String?,
          let type = UTType(identifier), type.conforms(to: .image), type != .svg,
          let properties = CGImageSourceCopyPropertiesAtIndex(input, 0, nil) as? [CFString: Any],
          let width = properties[kCGImagePropertyPixelWidth] as? Int,
          let height = properties[kCGImagePropertyPixelHeight] as? Int,
          width > 0, height > 0, width <= 16000, height <= 16000, width * height <= 50_000_000,
          let image = CGImageSourceCreateThumbnailAtIndex(input, 0, [
              kCGImageSourceCreateThumbnailFromImageAlways: true,
              kCGImageSourceCreateThumbnailWithTransform: true,
              kCGImageSourceThumbnailMaxPixelSize: 2000
          ] as CFDictionary)
    else { return Reply(ok: false) }

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    let supported = Set(try request.supportedRecognitionLanguages())
    request.recognitionLanguages = languages.filter { supported.contains($0) }
    if let language = message.language, languages.contains(language), supported.contains(language) {
        request.recognitionLanguages = [language]
    } else {
        request.automaticallyDetectsLanguage = true
    }
    try VNImageRequestHandler(cgImage: image).perform([request])
    let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        .filter { !$0.isEmpty }
        .joined(separator: "\n")
        .trimmingCharacters(in: .whitespacesAndNewlines)
    return Reply(ok: true, text: String(decoding: text.utf16.prefix(maxTextLength), as: UTF16.self))
}

private func handleRequest() throws -> Reply {
    guard let request = try readRequest() else { return Reply(ok: false) }
    switch request.type {
    case "status": return Reply(ok: true)
    case "recognize": return try recognize(request)
    default: return Reply(ok: false)
    }
}

try? writeReply((try? handleRequest()) ?? Reply(ok: false))
