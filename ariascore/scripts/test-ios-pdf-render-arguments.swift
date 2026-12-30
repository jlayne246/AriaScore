import Foundation

@main
struct PdfRenderArgumentsTests {
  static func main() {
    let bridgedOptions: [String: Any] = [
      "page": 1.0 as Double,
      "width": 400.0 as Double,
      "height": 600.0 as Double
    ]
    precondition(PdfRenderArguments.positiveInteger(bridgedOptions["page"]) == 1)
    precondition(PdfRenderArguments.positiveInteger(bridgedOptions["width"]) == 400)
    precondition(PdfRenderArguments.positiveInteger(bridgedOptions["height"]) == 600)
    precondition(PdfRenderArguments.positiveInteger(1 as Int) == 1)
    precondition(PdfRenderArguments.positiveInteger(NSNumber(value: 252.0)) == 252)

    let invalid: [Any?] = [nil, 0, -1, true, false, NSNumber(value: true), "1", 1.5, Double.nan, Double.infinity, Double.greatestFiniteMagnitude]
    for value in invalid {
      precondition(PdfRenderArguments.positiveInteger(value) == nil)
    }
    print("PDF render argument regression checks passed")
  }
}
