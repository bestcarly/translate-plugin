import SafariServices

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?[SFExtensionMessageKey] as? [String: Any] ?? [:]
        Task {
            let response = NSExtensionItem()
            response.userInfo = [SFExtensionMessageKey: await Self.reply(to: message)]
            context.completeRequest(returningItems: [response])
        }
    }

    private static func reply(to message: [String: Any]) async -> [String: Any] {
        switch message["type"] as? String {
        case "status":
            return ["ok": true]
        case "recognize":
            guard let image = message["image"] as? String,
                  let text = try? TextRecognizer.recognize(base64: image, language: message["language"] as? String)
            else { return ["ok": false] }
            return ["ok": true, "text": text]
        case "translate":
            guard let text = message["text"] as? String, let target = message["target"] as? String else {
                return ["ok": false]
            }
            return await AppleTranslator.translate(text, from: message["source"] as? String, to: target)
        default:
            return ["ok": false]
        }
    }
}
