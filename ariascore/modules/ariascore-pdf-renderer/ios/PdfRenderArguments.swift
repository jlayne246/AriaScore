import Foundation
import CoreFoundation

// Untyped Expo dictionaries carry JavaScript numbers as Double/NSNumber,
// rather than guaranteeing Swift Int. Validate before converting.
enum PdfRenderArguments {
  static func positiveInteger(_ value: Any?) -> Int? {
    guard let value,
          let number = value as? NSNumber,
          CFGetTypeID(number) != CFBooleanGetTypeID(),
          let integer = Int(exactly: number.doubleValue),
          integer > 0 else {
      return nil
    }
    return integer
  }
}
