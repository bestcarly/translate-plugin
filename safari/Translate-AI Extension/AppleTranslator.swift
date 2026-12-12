import Foundation
import NaturalLanguage
import Translation

enum AppleTranslator {
    static func language(_ code: String?, text: String) -> Locale.Language? {
        switch code {
        case "zh-CN": return Locale.Language(identifier: "zh-Hans")
        case "zh-TW": return Locale.Language(identifier: "zh-Hant")
        case nil, "", "auto", "zh":
            guard let detected = NLLanguageRecognizer.dominantLanguage(for: text) else { return nil }
            return Locale.Language(identifier: detected.rawValue)
        case let code?:
            guard code.range(of: "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$", options: .regularExpression) != nil else {
                return nil
            }
            return Locale.Language(identifier: code)
        }
    }

    private static func same(_ a: Locale.Language, _ b: Locale.Language) -> Bool {
        a.languageCode == b.languageCode && (a.script ?? a.maximalIdentifier.script) == (b.script ?? b.maximalIdentifier.script)
    }

    static func translate(_ text: String, from source: String?, to target: String) async -> [String: Any] {
        guard #available(macOS 26.0, *) else { return ["ok": false, "code": "os"] }
        guard let to = language(target, text: target), target != "zh", let from = language(source, text: text) else {
            return ["ok": false, "code": "language"]
        }
        if same(from, to) { return ["ok": true, "text": text] }
        guard await LanguageAvailability().status(from: from, to: to) != .unsupported else {
            return ["ok": false, "code": "language"]
        }
        do {
            let session = TranslationSession(installedSource: from, target: to)
            return ["ok": true, "text": try await session.translate(text).targetText]
        } catch {
            return ["ok": false, "code": "language", "detail": error.localizedDescription]
        }
    }
}

private extension String {
    var script: Locale.Script? { Locale.Language(identifier: self).script }
}
