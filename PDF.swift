import Foundation
import PDFKit
let input = FileHandle.standardInput.readDataToEndOfFile()
if let pdf = PDFDocument(data: input), !pdf.isLocked, pdf.pageCount <= 350 {
    var count = 0
    for i in 0..<pdf.pageCount {
        let line = pdf.page(at:i)?.string ?? ""
        count += line.utf8.count
        if count > 1000000 { exit(1) }
        print(line)
    }
}
