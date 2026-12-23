import ExpoModulesCore
import StoreKit

public class MiaStoreVerificationModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MiaStoreVerification")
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
