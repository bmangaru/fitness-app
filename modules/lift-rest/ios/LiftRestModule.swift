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
    var title: String
    var subtitle: String
    var overTitle: String
    var overSub: String
    var target: String
    var last: String
    var ask: String
    var answer: String
    var lines: [String: String]
  }

  var workout: String
}

/// The text the app sends when a rest starts.
private struct LiveInfo: Codable {
  var title: String
  var subtitle: String
  var overTitle: String
  var overSub: String
  var target: String
  var last: String
  var ask: String
  var askId: String
  var answer: String
  var lines: [String: String]
}

/// The rest countdown on the Lock Screen (Live Activity), plus the shared rest state that the
/// Lock Screen's buttons (−30 / +30 / Skip and the faces) change while the app is in the background.
public class LiftRestModule: Module {
  private let store = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

  public func definition() -> ModuleDefinition {
    Name("LiftRest")

    /// info: the card's text as JSON, body for the "Rest over" notification, endsAt in ms.
    AsyncFunction("start") { (infoJson: String, body: String, endsAtMs: Double, totalSec: Int) async in
      self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: body)
      guard let data = infoJson.data(using: .utf8), let info = try? JSONDecoder().decode(LiveInfo.self, from: data) else { return }
      // A new question clears the last answer.
      self.store.set(info.askId, forKey: "lift.rest.askId")
      if !info.askId.isEmpty && self.store.string(forKey: "lift.rest.feelFor") != info.askId {
        self.store.set("", forKey: "lift.rest.feel")
        self.store.set("", forKey: "lift.rest.feelFor")
      }
      guard #available(iOS 16.2, *) else { return }
      let state = RestActivityAttributes.ContentState(
        endsAt: Date(timeIntervalSince1970: endsAtMs / 1000),
        totalSec: totalSec,
        title: info.title,
        subtitle: info.subtitle,
        overTitle: info.overTitle,
        overSub: info.overSub,
        target: info.target,
        last: info.last,
        ask: info.ask,
        answer: info.answer,
        lines: info.lines
      )
      // One card at a time: the old one goes when a new rest starts.
      for activity in Activity<RestActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      _ = try? Activity.request(
        attributes: RestActivityAttributes(workout: "lift"),
        content: ActivityContent(state: state, staleDate: state.endsAt),
        pushType: nil
      )
    }

    AsyncFunction("update") { (endsAtMs: Double, totalSec: Int) async in
      self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: nil)
      guard #available(iOS 16.2, *) else { return }
      let endsAt = Date(timeIntervalSince1970: endsAtMs / 1000)
      for activity in Activity<RestActivityAttributes>.activities {
        var state = activity.content.state
        state.endsAt = endsAt
        state.totalSec = totalSec
        await activity.update(ActivityContent(state: state, staleDate: endsAt))
      }
    }

    /// Answered in the app: the card swaps its faces for the answer.
    AsyncFunction("answer") { (feel: String) async in
      guard #available(iOS 16.2, *) else { return }
      for activity in Activity<RestActivityAttributes>.activities {
        var state = activity.content.state
        guard !state.ask.isEmpty else { continue }
        state.answer = feel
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

    /// The rest as saved, which the Lock Screen buttons may have changed (endsAt 0 = skipped / none),
    /// and any face tapped there.
    Function("read") { () -> [String: Any] in
      return [
        "endsAt": self.store.double(forKey: "lift.rest.endsAt"),
        "totalSec": self.store.integer(forKey: "lift.rest.totalSec"),
        "feel": self.store.string(forKey: "lift.rest.feel") ?? "",
        "feelFor": self.store.string(forKey: "lift.rest.feelFor") ?? "",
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
