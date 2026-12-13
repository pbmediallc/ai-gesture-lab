import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    private var fenster: NSWindow!
    private var web: WKWebView!
    private var ziele: [ObjectIdentifier: URL] = [:]
    private let argumente = CommandLine.arguments

    func applicationDidFinishLaunching(_ notification: Notification) {
        baueMenue()

        let einstellung = WKWebViewConfiguration()
        einstellung.setURLSchemeHandler(LabDateien(), forURLScheme: LabDateien.schema)
        einstellung.mediaTypesRequiringUserActionForPlayback = []
        einstellung.preferences.setValue(true, forKey: "developerExtrasEnabled")

        web = WKWebView(frame: .zero, configuration: einstellung)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        if #available(macOS 13.3, *) { web.isInspectable = true }

        let groesse = NSRect(x: 0, y: 0, width: 1440, height: 900)
        fenster = NSWindow(contentRect: groesse, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        fenster.title = "AI Gesture Lab"
        fenster.appearance = NSAppearance(named: .darkAqua)
        fenster.backgroundColor = NSColor(red: 0.012, green: 0.027, blue: 0.051, alpha: 1)
        fenster.minSize = NSSize(width: 960, height: 620)
        fenster.collectionBehavior = [.fullScreenPrimary]
        fenster.contentView = web
        fenster.setFrameAutosaveName("GestureLabFenster")
        if fenster.frame.width < 960 { fenster.setFrame(groesse, display: false) }
        fenster.center()
        fenster.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        lade()
        if argumente.contains("--selbsttest") { selbsttest() }
        if argumente.contains("--pruefbilder") || UserDefaults.standard.string(forKey: "pruefbilder") != nil { pruefbilder() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func lade(_ anhang: String = "") {
        var adresse = LabDateien.start.absoluteString + anhang
        if let i = argumente.firstIndex(of: "--adresse"), argumente.indices.contains(i + 1) { adresse = LabDateien.start.absoluteString + argumente[i + 1] }
        web.load(URLRequest(url: URL(string: adresse)!))
    }

    // MARK: Menü

    private func baueMenue() {
        let haupt = NSMenu()
        let name = "AI Gesture Lab"

        let appMenue = NSMenu()
        appMenue.addItem(withTitle: "Über \(name)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenue.addItem(.separator())
        appMenue.addItem(withTitle: "\(name) ausblenden", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenue.addItem(withTitle: "\(name) beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let appPunkt = NSMenuItem(); appPunkt.submenu = appMenue; haupt.addItem(appPunkt)

        let lab = NSMenu(title: "Lab")
        lab.addItem(withTitle: "Start-Assistent", action: #selector(zeigeAssistent), keyEquivalent: "1").target = self
        lab.addItem(withTitle: "Studio", action: #selector(zeigeStudio), keyEquivalent: "2").target = self
        lab.addItem(withTitle: "Nur der Kern", action: #selector(zeigeKern), keyEquivalent: "3").target = self
        lab.addItem(.separator())
        lab.addItem(withTitle: "Farbwelt wechseln", action: #selector(wechsleFarbe), keyEquivalent: "g").target = self
        lab.addItem(withTitle: "Neu laden", action: #selector(neuLaden), keyEquivalent: "r").target = self
        lab.addItem(.separator())
        lab.addItem(withTitle: "Aufnahmen im Finder zeigen", action: #selector(zeigeAufnahmen), keyEquivalent: "").target = self
        let labPunkt = NSMenuItem(); labPunkt.submenu = lab; haupt.addItem(labPunkt)

        let fensterMenue = NSMenu(title: "Fenster")
        fensterMenue.addItem(withTitle: "Vollbild", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command, .control]
        fensterMenue.addItem(withTitle: "Im Dock ablegen", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        let fensterPunkt = NSMenuItem(); fensterPunkt.submenu = fensterMenue; haupt.addItem(fensterPunkt)
        NSApp.windowsMenu = fensterMenue
        NSApp.mainMenu = haupt
    }

    @objc private func zeigeAssistent() { web.load(URLRequest(url: URL(string: "lab://app/index.html?assistent=1")!)) }
    @objc private func zeigeStudio() { web.load(URLRequest(url: URL(string: "lab://app/index.html?studio=1")!)) }
    @objc private func zeigeKern() { web.load(URLRequest(url: URL(string: "lab://app/kern.html")!)) }
    @objc private func neuLaden() { web.reload() }
    @objc private func wechsleFarbe() {
        web.evaluateJavaScript("import('./src/thema.js').then(m => m.wechsleThema())", completionHandler: nil)
    }
    @objc private func zeigeAufnahmen() { NSWorkspace.shared.open(aufnahmeOrdner()) }

    // MARK: Kamera

    /// Das Lab darf die Kamera benutzen, sonst niemand. macOS fragt beim ersten Mal selbst nach (NSCameraUsageDescription).
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.protocol == LabDateien.schema && type == .camera ? .grant : .deny)
    }

    // MARK: Seitenwechsel und Aufnahmen

    func webView(_ webView: WKWebView, decidePolicyFor aktion: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = aktion.request.url else { return decisionHandler(.cancel) }
        if aktion.shouldPerformDownload || url.scheme == "blob" && aktion.navigationType == .linkActivated { return decisionHandler(.download) }
        if url.scheme == LabDateien.schema || url.scheme == "blob" || url.scheme == "about" { return decisionHandler(.allow) }
        // Alles andere (Links nach draußen) öffnet der normale Browser
        if url.scheme == "https" || url.scheme == "http" { NSWorkspace.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    private func aufnahmeOrdner() -> URL {
        let filme = FileManager.default.urls(for: .moviesDirectory, in: .userDomainMask).first ?? FileManager.default.homeDirectoryForCurrentUser
        let ordner = filme.appendingPathComponent("AI Gesture Lab", isDirectory: true)
        try? FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
        return ordner
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        var ziel = aufnahmeOrdner().appendingPathComponent(suggestedFilename)
        var nr = 2
        while FileManager.default.fileExists(atPath: ziel.path) {
            let stamm = (suggestedFilename as NSString).deletingPathExtension, endung = (suggestedFilename as NSString).pathExtension
            ziel = aufnahmeOrdner().appendingPathComponent("\(stamm)-\(nr).\(endung)")
            nr += 1
        }
        ziele[ObjectIdentifier(download)] = ziel
        completionHandler(ziel)
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let ziel = ziele.removeValue(forKey: ObjectIdentifier(download)) { NSWorkspace.shared.activateFileViewerSelecting([ziel]) }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        ziele.removeValue(forKey: ObjectIdentifier(download))
        NSLog("Aufnahme nicht gespeichert: \(error.localizedDescription)")
    }

    // MARK: Prüfbilder (Start mit `--pruefbilder <Ordner>` oder dauerhaft: `defaults write llc.pbmedia.gesturelab pruefbilder <Ordner>`; drei Fotos des Fensters pro Sekunde in einen Ordner, die letzte Minute bleibt)

    private func pruefbilder() {
        var ordner = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Movies/AI Gesture Lab/Pruefbilder", isDirectory: true)
        if let i = argumente.firstIndex(of: "--pruefbilder"), argumente.indices.contains(i + 1), argumente[i + 1].hasPrefix("/") { ordner = URL(fileURLWithPath: argumente[i + 1], isDirectory: true) }
        else if let pfad = UserDefaults.standard.string(forKey: "pruefbilder"), pfad.hasPrefix("/") { ordner = URL(fileURLWithPath: pfad, isDirectory: true) }
        try? FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
        var nr = 0
        Timer.scheduledTimer(withTimeInterval: 0.33, repeats: true) { [weak self] _ in
            guard let self else { return }
            let einstellung = WKSnapshotConfiguration()
            einstellung.snapshotWidth = 900
            self.web.takeSnapshot(with: einstellung) { bild, _ in
                guard let tiff = bild?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                      let jpg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.6]) else { return }
                nr += 1
                try? jpg.write(to: ordner.appendingPathComponent(String(format: "bild-%04d.jpg", nr)))
                if nr > 180 { try? FileManager.default.removeItem(at: ordner.appendingPathComponent(String(format: "bild-%04d.jpg", nr - 180))) }
            }
        }
    }

    // MARK: Selbsttest (für den Bau: `--selbsttest` lädt das Lab, schreibt Befund und Foto nach /tmp und beendet sich)

    private func selbsttest() {
        let ordner = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("gesturelab-selbsttest", isDirectory: true)
        try? FileManager.default.createDirectory(at: ordner, withIntermediateDirectories: true)
        let warte = argumente.contains("--mit-kamera") ? 14.0 : 6.0
        DispatchQueue.main.asyncAfter(deadline: .now() + warte) { [self] in
            let frage = """
            JSON.stringify({
              adresse: location.href, sicher: window.isSecureContext, kameraApi: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
              assistent: !!document.querySelector('.la.ist-offen'), studio: !!document.querySelector('.grasp-studio.is-open'),
              sensor: window.lab ? window.lab.sensor.lastState : null, video: window.lab && window.lab.sensor.videoElement ? window.lab.sensor.videoElement.videoWidth : 0,
              rekorder: typeof MediaRecorder !== 'undefined' ? ['video/mp4','video/webm'].filter(m => MediaRecorder.isTypeSupported(m)) : [],
              schriften: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).length
            })
            """
            web.evaluateJavaScript(frage) { [self] wert, fehler in
                let text = (wert as? String) ?? "FEHLER \(String(describing: fehler))"
                try? text.write(to: ordner.appendingPathComponent("befund.json"), atomically: true, encoding: .utf8)
                web.takeSnapshot(with: nil) { bild, _ in
                    if let tiff = bild?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) {
                        try? png.write(to: ordner.appendingPathComponent("fenster.png"))
                    }
                    print(text)
                    NSApp.terminate(nil)
                }
            }
        }
    }
}
