import ExpoModulesCore
import Foundation
import StoreKit

public class MiaStoreVerificationModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MiaStoreVerification")
    // Local hint only: never refresh the receipt or contact Apple before purchase.
    // A missing receipt is expected for some first-time sandbox installations.
    Function("localInstallationHint") { () -> [String: String] in
      let marker: String
      switch Bundle.main.appStoreReceiptURL?.lastPathComponent {
      case "sandboxReceipt": marker = "SandboxReceipt"
      case "receipt": marker = "ProductionReceipt"
      case nil: marker = "MissingReceipt"
      default: marker = "UnexpectedReceipt"
      }
      return ["marker": marker, "bundleId": Bundle.main.bundleIdentifier ?? ""]
    }
    AsyncFunction("verifyInstallation") { (refresh: Bool) async throws -> [String: String]? in
      if #available(iOS 16.0, *) {
        let result: VerificationResult<AppTransaction>
        if refresh {
          result = try await AppTransaction.refresh()
        } else {
          result = try await AppTransaction.shared
        }
        switch result {
        case .verified(let transaction):
          return [
            "environment": transaction.environment == .sandbox ? "Sandbox" : "NonSandbox",
            "bundleId": transaction.bundleID
          ]
        case .unverified:
          return nil
        }
      }
      return nil
    }
  }
}
