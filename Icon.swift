import AppKit
func icon(_ n:Int, _ name:String) throws {
    let image=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let ctx=NSGraphicsContext(bitmapImageRep:image)!
    NSGraphicsContext.current=ctx
    ctx.cgContext.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
    let tile=NSBezierPath(roundedRect:NSRect(x:98,y:98,width:828,height:828),xRadius:192,yRadius:192)
    NSGraphicsContext.saveGraphicsState()
    let shadow=NSShadow()
    shadow.shadowOffset=NSSize(width:0,height:-20)
    shadow.shadowBlurRadius=24
    shadow.shadowColor = .black.withAlphaComponent(0.26)
    shadow.set()
    NSColor.systemBlue.setFill()
    tile.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSGradient(starting:NSColor(srgbRed:0.36,green:0.56,blue:1,alpha:1),ending:NSColor(srgbRed:0.09,green:0.2,blue:0.81,alpha:1))!.draw(in:tile,angle:-75)
    let check=NSBezierPath()
    check.move(to:NSPoint(x:295,y:510))
    check.line(to:NSPoint(x:457,y:332))
    check.line(to:NSPoint(x:705,y:696))
    check.lineCapStyle = .round
    check.lineJoinStyle = .round
    check.lineWidth=107
    NSColor.white.setStroke()
    check.stroke()
    NSColor(srgbRed:1,green:0.53,blue:0.28,alpha:1).setFill()
    NSBezierPath(ovalIn:NSRect(x:680,y:258,width:132,height:132)).fill()
    try image.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:name))
}
for size in [16,32,128,256,512] {
    try icon(size,".build/Lastlook.iconset/icon_\(size)x\(size).png")
    try icon(size*2,".build/Lastlook.iconset/icon_\(size)x\(size)@2x.png")
}
