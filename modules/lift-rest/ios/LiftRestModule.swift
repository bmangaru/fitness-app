import ActivityKit
import ExpoModulesCore
import Foundation

/// Same shape as RestActivityAttributes in targets/rest-widget/_shared/RestShared.swift.
/// iOS matches the two by name, so keep them identical.
@available(iOS 16.1, *)
struct RestActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var endsAt: Date
    var totalSec: Int
  }

  var title: String
  var subtitle: String
}

/// The rest countdown on the Lock Screen (Live Activity), plus the shared rest state that the
/// Lock Screen's −30 / +30 / Skip buttons change while the app is in the background.
public class LiftRestModule: Module {
  private let store = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

  public func definition() -> ModuleDefinition {
    Name("LiftRest")

    /// title "Bench Press", subtitle "Set 3 next", body for the notification, endsAt in ms.
    AsyncFunction("start") { (title: String, subtitle: String, body: String, endsAtMs: Double, totalSec: Int) async in
      self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: body)
      guard #available(iOS 16.2, *) else { return }
      let state = RestActivityAttributes.ContentState(endsAt: Date(timeIntervalSince1970: endsAtMs / 1000), totalSec: totalSec)
      // One card at a time: the old one goes when a new rest starts.
      for activity in Activity<RestActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      _ = try? Activity.request(
        attributes: RestActivityAttributes(title: title, subtitle: subtitle),
        content: ActivityContent(state: state, staleDate: state.endsAt),
        pushType: nil
      )
    }

    AsyncFunction("update") { (endsAtMs: Double, totalSec: Int) async in
      self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: nil)
      guard #available(iOS 16.2, *) else { return }
      let state = RestActivityAttributes.ContentState(endsAt: Date(timeIntervalSince1970: endsAtMs / 1000), totalSec: totalSec)
      for activity in Activity<RestActivityAttributes>.activities {
        await activity.update(ActivityContent(state: state, staleDate: state.endsAt))
      }
    }

    AsyncFunction("end") { () async in
      self.store.set(0.0, forKey: "lift.rest.endsAt")
      guard #available(iOS 16.2, *) else { return }
      for activity in Activity<RestActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }

    /// The rest as saved, which the Lock Screen buttons may have changed. endsAt 0 = skipped / none.
    Function("read") { () -> [String: Any] in
      return [
        "endsAt": self.store.double(forKey: "lift.rest.endsAt"),
        "totalSec": self.store.integer(forKey: "lift.rest.totalSec"),
      ]
    }

    Function("isEnabled") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }
  }

  private func save(endsAtMs: Double, totalSec: Int, body: String?) {
    store.set(endsAtMs, forKey: "lift.rest.endsAt")
    store.set(totalSec, forKey: "lift.rest.totalSec")
    if let body = body { store.set(body, forKey: "lift.rest.body") }
  }
}
