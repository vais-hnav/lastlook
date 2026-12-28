import AppKit
import WebKit
import UniformTypeIdentifiers

typealias Obj = [String:Any]
typealias Reply = (Any?, String?)->Void
let assets = Bundle.main.resourceURL!

class DeskWindow: NSWindow {
    override func sendEvent(_ event: NSEvent) {
        if event.type == .leftMouseDown, let view = contentView, attachedSheet == nil {
            let pt=event.locationInWindow
            let top=view.bounds.height-pt.y
            if top > 28 && top < 60 && pt.x > 240 && pt.x < view.bounds.width-210 && !isModalPanel {
                if event.clickCount == 2 { performZoom(nil) } else { performDrag(with:event) }
                return
            }
        }
        super.sendEvent(event)
    }
}

func engine(_ input: Data) throws -> Obj {
    let task = Process(), sink = Pipe(), source = Pipe()
    task.executableURL = URL(fileURLWithPath:"/usr/bin/python3")
    task.arguments = ["-I","-B",assets.appendingPathComponent("engine.py").path]
    task.environment = ["PATH":"/usr/bin:/bin","HOME":NSHomeDirectory(),"LANG":"en_US.UTF-8",
                        "LASTLOOK_PDF":Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("readPDF").path]
    task.standardInput = source
    task.standardOutput = sink
    try task.run()
    try source.fileHandleForWriting.write(contentsOf: input)
    try source.fileHandleForWriting.close()
    let bytes = sink.fileHandleForReading.readDataToEndOfFile()
    task.waitUntilExit()
    return try JSONSerialization.jsonObject(with:bytes) as? Obj ?? [:]
}

class App: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, NSWindowDelegate {
    var window:NSWindow!
    var web:WKWebView!
    var ready=false
    var pending=[String]()
    let defaults = UserDefaults.standard
    func applicationDidFinishLaunching(_ notification: Notification) {
        let main=NSMenu()
        func menu(_ title:String, _ commands:[(String,String,String)]) {
            let item=main.addItem(withTitle:title,action:nil,keyEquivalent:"")
            let list=NSMenu(title:title)
            item.submenu=list
            for (name, action, key) in commands {
                if name.isEmpty { list.addItem(.separator());continue }
                list.addItem(withTitle:name,action:NSSelectorFromString(action),keyEquivalent:key)
            }
        }
        menu("Lastlook",[("About Lastlook","orderFrontStandardAboutPanel:",""),("","",""),("Hide Lastlook","hide:","h"),("Quit Lastlook","terminate:","q")])
        menu("File",[("Add files…","addFiles:","o"),("Refresh","refresh:","r"),("Close","performClose:","w")])
        menu("Edit",[("Undo","undo:","z"),("Redo","redo:","Z"),("","",""),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")])
        menu("Window",[("Minimize","performMiniaturize:","m"),("Zoom","performZoom:","")])
        NSApp.mainMenu=main
        let config=WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self, contentWorld:.page, name:"native")
        web=WKWebView(frame:.zero, configuration:config)
        web.navigationDelegate=self
        let rect=NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1400,height:900)
        window=DeskWindow(contentRect:NSRect(x:0,y:0,width:min(1210,rect.width-36),height:min(820,rect.height-32)),styleMask:[.titled,.resizable,.closable,.miniaturizable,.fullSizeContentView], backing:.buffered,defer:false)
        window.minSize=NSSize(width:930,height:620)
        window.title="Lastlook"
        window.titlebarAppearsTransparent=true
        window.titleVisibility = .hidden
        window.appearance=NSAppearance(named:.aqua)
        window.isReleasedWhenClosed=false
        window.delegate=self
        window.contentView=web
        window.center()
        window.setFrameAutosaveName("Desk")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        let dir=assets.appendingPathComponent("web")
        web.loadFileURL(dir.appendingPathComponent("index.html"),allowingReadAccessTo:dir)
    }
    func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.standardizedFileURL == assets.appendingPathComponent("web/index.html").standardizedFileURL ? .allow : .cancel)
    }
    @objc func addFiles(_ sender: Any) { web.evaluateJavaScript("addFiles()") }
    @objc func refresh(_ sender: Any) { web.evaluateJavaScript("refresh()") }
    func application(_ application:NSApplication, open urls:[URL]) {
        pending += urls.filter{$0.isFileURL}.map{$0.path}
        if ready { drain() }
    }
    func drain() {
        guard !pending.isEmpty else {return}
        web.callAsyncJavaScript("await addFiles(paths)",arguments:["paths":pending],in:nil,in:.page){_ in}
        pending=[]
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage,replyHandler reply:@escaping Reply) {
        guard message.frameInfo.isMainFrame, let body=message.body as? Obj, let op=body["op"] as? String else {reply(nil,"Invalid request");return}
        let path=body["path"] as? String ?? ""
        switch op {
        case "ready":
            ready=true
            reply(true,nil)
            drain()
            return
        case "load":
            reply(defaults.array(forKey:"projects") ?? [],nil);return
        case "persist":
            if let items=body["items"] as? [Obj] { defaults.set(items,forKey:"projects") }
        case "copy":
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(body["text"] as? String ?? "",forType:.string)
        case "reveal": NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath:path)])
        case "open":
            let url=URL(fileURLWithPath:path)
            if ["docx","pages","pdf"].contains(url.pathExtension.lowercased()) { NSWorkspace.shared.open(url) }
        case "choose":
            let panel=NSOpenPanel()
            let kind=body["kind"] as? String ?? ""
            panel.canChooseDirectories=kind=="folder" || kind=="save"
            panel.canChooseFiles = !panel.canChooseDirectories
            panel.allowsMultipleSelection=kind=="add"
            if kind=="add" {panel.allowedContentTypes=[.zip,UTType(filenameExtension:"docx")!]}
            if kind=="replace",let ext=body["ext"] as? String,let type=UTType(filenameExtension:ext) {panel.allowedContentTypes=[type]}
            panel.message=body["prompt"] as? String ?? ""
            panel.prompt=kind=="save" ? "Save here" : "Choose"
            panel.directoryURL=FileManager.default.urls(for:.documentDirectory,in:.userDomainMask).first
            panel.beginSheetModal(for:window){answer in reply(answer == .OK ? panel.urls.map{$0.path} : [],nil)}
            return
        case "scan","diff","export","candidate": break
        default: reply(nil,"Unknown action");return
        }
        if ["scan","diff","export","candidate"].contains(body["op"] as? String ?? "") {
            guard let input=try? JSONSerialization.data(withJSONObject:body) else {reply(nil,"Invalid input");return}
            DispatchQueue.global(qos:.userInitiated).async {
                do {
                    let result=try engine(input)
                    DispatchQueue.main.async{ reply(result["value"],result["error"] as? String) }
                } catch { DispatchQueue.main.async{reply(nil,error.localizedDescription)} }
            }
        } else {reply(true,nil)}
    }
}
let app=NSApplication.shared
let delegate=App()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
