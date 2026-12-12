import SafariServices
import SwiftUI
import Translation

private let extensionIdentifier = "com.bestcarly.TranslateAI.Extension"
private let chinese = Locale.preferredLanguages.first?.hasPrefix("zh") == true

private func L(_ english: String, _ chinese_: String) -> String { chinese ? chinese_ : english }

private func name(_ language: Locale.Language) -> String {
    let identifier = language.languageCode == "zh"
        ? "zh-\(language.script?.identifier ?? "Hans")" : language.minimalIdentifier
    return Locale.current.localizedString(forIdentifier: identifier) ?? identifier
}

struct ContentView: View {
    @Environment(\.scenePhase) private var scenePhase
    @State private var enabled: Bool?
    @State private var languages: [Locale.Language] = []
    @State private var source = Locale.Language(identifier: "en")
    @State private var target = Locale.Language(identifier: chinese ? "zh-Hans" : "es")
    @State private var status: LanguageAvailability.Status?
    @State private var download: TranslationSession.Configuration?

    var body: some View {
        VStack(spacing: 20) {
            header
            GroupBox {
                VStack(alignment: .leading, spacing: 12) {
                    feature("text.viewfinder", L("Image text recognition", "图片文字识别"),
                            L("Hover OCR runs on this Mac with Vision. Nothing to install.", "悬停识图由本机 Vision 完成，无需安装任何助手。"))
                    Divider()
                    feature("translate", L("Apple Translation", "Apple 翻译"),
                            L("Choose it as the service in the extension settings to translate on device, without an API key.",
                              "在扩展设置中把服务选为 Apple 翻译，即可在本机离线翻译，无需 API Key。"))
                    offline
                }
                .padding(6)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(28)
        .frame(width: 500)
        .background(.regularMaterial)
        .task { await load() }
        .task(id: [source, target]) { await refreshStatus() }
        .onChange(of: scenePhase) { refreshExtension() }
        .translationTask(download) { session in
            try? await session.prepareTranslation()
            await refreshStatus()
        }
    }

    private var header: some View {
        VStack(spacing: 10) {
            Image(nsImage: NSApp.applicationIconImage)
                .resizable()
                .frame(width: 84, height: 84)
            Text("Translate-AI").font(.title.weight(.semibold))
            Label(stateText, systemImage: enabled == true ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
                .foregroundStyle(enabled == true ? .green : .orange)
                .opacity(enabled == nil ? 0 : 1)
            Button(L("Open Safari Extension Settings…", "打开 Safari 扩展设置…")) {
                SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionIdentifier)
            }
            .controlSize(.large)
            .buttonStyle(.borderedProminent)
        }
    }

    private var stateText: String {
        enabled == true
            ? L("The extension is on in Safari", "扩展已在 Safari 中启用")
            : L("Turn on the extension in Safari Settings", "请在 Safari 设置中启用扩展")
    }

    private var offline: some View {
        HStack(spacing: 8) {
            picker(L("From", "源语言"), $source)
            Image(systemName: "arrow.right").foregroundStyle(.secondary)
            picker(L("To", "目标语言"), $target)
            Spacer(minLength: 0)
            switch status {
            case .installed:
                Label(L("Ready", "已就绪"), systemImage: "checkmark.circle.fill").foregroundStyle(.green)
            case .supported:
                Button(L("Download", "下载")) {
                    if download == nil {
                        download = TranslationSession.Configuration(source: source, target: target)
                    } else {
                        download?.source = source
                        download?.target = target
                        download?.invalidate()
                    }
                }
            case .unsupported:
                Text(L("Not supported", "不支持")).foregroundStyle(.secondary)
            default:
                EmptyView()
            }
        }
        .padding(.leading, 34)
    }

    private func picker(_ title: String, _ selection: Binding<Locale.Language>) -> some View {
        Picker(title, selection: selection) {
            ForEach(languages, id: \.self) { Text(name($0)).tag($0) }
        }
        .labelsHidden()
        .frame(maxWidth: 130)
    }

    private func feature(_ symbol: String, _ title: String, _ detail: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .font(.title3)
                .foregroundStyle(.tint)
                .frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(detail).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func load() async {
        refreshExtension()
        let supported = await LanguageAvailability().supportedLanguages
        languages = supported.sorted { name($0).localizedCompare(name($1)) == .orderedAscending }
        let match = { (wanted: Locale.Language) in
            supported.first { $0.maximalIdentifier == wanted.maximalIdentifier } ?? supported.first ?? wanted
        }
        source = match(source)
        target = match(target)
    }

    private func refreshStatus() async {
        status = await LanguageAvailability().status(from: source, to: target)
    }

    private func refreshExtension() {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionIdentifier) { state, _ in
            Task { @MainActor in enabled = state?.isEnabled ?? false }
        }
    }
}
