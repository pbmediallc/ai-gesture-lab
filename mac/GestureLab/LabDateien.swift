import Foundation
import WebKit
import UniformTypeIdentifiers

/// Liefert die Dateien des Labs aus dem App-Paket unter der Adresse `lab://app/…`.
/// Eine eigene Adresse statt `file://`, weil JavaScript-Module und die Kamera einen richtigen Ursprung brauchen.
final class LabDateien: NSObject, WKURLSchemeHandler {
    static let schema = "lab"
    static let start = URL(string: "lab://app/index.html")!

    private let wurzel: URL

    override init() {
        wurzel = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true).standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start aufgabe: WKURLSchemeTask) {
        guard let url = aufgabe.request.url else { return aufgabe.didFailWithError(URLError(.badURL)) }
        var pfad = url.path
        if pfad.isEmpty || pfad == "/" { pfad = "/index.html" }
        let datei = wurzel.appendingPathComponent(String(pfad.dropFirst())).standardizedFileURL

        // Nichts außerhalb des web-Ordners herausgeben
        guard datei.path.hasPrefix(wurzel.path + "/"), let daten = try? Data(contentsOf: datei, options: .mappedIfSafe) else {
            let antwort = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain; charset=utf-8"])!
            aufgabe.didReceive(antwort)
            aufgabe.didReceive(Data("Nicht gefunden".utf8))
            aufgabe.didFinish()
            return
        }
        let kopf = [
            "Content-Type": Self.typ(datei.pathExtension.lowercased()),
            "Content-Length": String(daten.count),
            "Cache-Control": "no-cache",
            "Access-Control-Allow-Origin": "*",
        ]
        aufgabe.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: kopf)!)
        if aufgabe.request.httpMethod != "HEAD" { aufgabe.didReceive(daten) }
        aufgabe.didFinish()
    }

    func webView(_ webView: WKWebView, stop aufgabe: WKURLSchemeTask) {}

    private static func typ(_ endung: String) -> String {
        switch endung {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json"
        case "wasm": return "application/wasm"
        case "woff2": return "font/woff2"
        case "task", "tflite", "binarypb": return "application/octet-stream"
        default: return UTType(filenameExtension: endung)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
