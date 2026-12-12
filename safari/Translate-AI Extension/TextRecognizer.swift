import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

enum TextRecognizer {
    private static let maxImageBytes = 6 * 1024 * 1024
    private static let maxTextLength = 2000
    private static let languages = ["zh-Hans", "zh-Hant", "ja", "en"]

    static func recognize(base64: String, language: String?) throws -> String? {
        guard let data = Data(base64Encoded: base64), !data.isEmpty, data.count <= maxImageBytes,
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
        else { return nil }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        let supported = Set(try request.supportedRecognitionLanguages())
        request.recognitionLanguages = languages.filter { supported.contains($0) }
        if let language, languages.contains(language), supported.contains(language) {
            request.recognitionLanguages = [language]
        } else {
            request.automaticallyDetectsLanguage = true
        }
        try VNImageRequestHandler(cgImage: image).perform([request])
        let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            .filter { !$0.isEmpty }
            .joined(separator: "\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return String(decoding: text.utf16.prefix(maxTextLength), as: UTF16.self)
    }
}
