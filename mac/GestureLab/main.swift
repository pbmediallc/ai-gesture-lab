// AI GESTURE LAB · Mac-App.
// Ein Fenster, darin das Lab aus dem Ordner `web` im App-Paket. Kein Server, kein Netz nötig.

import Cocoa

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
