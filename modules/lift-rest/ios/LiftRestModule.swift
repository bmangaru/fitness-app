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

/// The rest countdown on the Lock Screen (Live Activity), plus the shared rest state that the
/// Lock Screen's buttons (−30 / +30 / Skip and the faces) change while the app is in the background.
public class LiftRestModule: Module {
  private let store = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

  public func definition() -> ModuleDefinition {
    Name("LiftRest")

    /// info: the card's text (title, subtitle, …), body for the "Rest over" notification, endsAt in ms.
    /// Each field is read on its own with a default, so one odd field can't stop the card.
    /// Returns what happened, which is also saved for Setup's "Lock Screen card" row.
    AsyncFunction("start") { (info: [String: Any], body: String, endsAtMs: Double, totalSec: Int) async -> String in
      self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: body)
      func text(_ key: String) -> String { info[key] as? String ?? "" }
      let askId = text("askId")
      // A new question clears the last answer.
      self.store.set(askId, forKey: "lift.rest.askId")
      if !askId.isEmpty && self.store.string(forKey: "lift.rest.feelFor") != askId {
        self.store.set("", forKey: "lift.rest.feel")
        self.store.set("", forKey: "lift.rest.feelFor")
      }
      guard #available(iOS 16.2, *) else { return self.status("Needs iOS 16.2 or later") }
      var lines: [String: String] = [:]
      if let raw = info["lines"] as? [String: Any] {
        for (k, v) in raw { if let v = v as? String { lines[k] = v } }
      }
      let state = RestActivityAttributes.ContentState(
        endsAt: Date(timeIntervalSince1970: endsAtMs / 1000),
        totalSec: totalSec,
        title: text("title"),
        subtitle: text("subtitle"),
        overTitle: text("overTitle"),
        overSub: text("overSub"),
        target: text("target"),
        last: text("last"),
        ask: text("ask"),
        answer: text("answer"),
        lines: lines
      )
      // One card at a time: the old one goes when a new rest starts.
      for activity in Activity<RestActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return self.status("Live Activities are off for Lift") }
      do {
        _ = try Activity.request(
          attributes: RestActivityAttributes(workout: "lift"),
          content: ActivityContent(state: state, staleDate: state.endsAt),
          pushType: nil
        )
        return self.status("Started")
      } catch {
        return self.status("iOS refused it: \(error.localizedDescription)")
      }
    }

    /// What happened the last time a card was started, and how many are running now.
    Function("status") { () -> [String: Any] in
      var running = 0
      var enabled = false
      if #available(iOS 16.2, *) {
        running = Activity<RestActivityAttributes>.activities.filter { $0.activityState == .active }.count
        enabled = ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return [
        "last": self.store.string(forKey: "lift.rest.status") ?? "",
        "at": self.store.double(forKey: "lift.rest.statusAt"),
        "running": running,
        "enabled": enabled,
      ]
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

  private func status(_ text: String) -> String {
    store.set(text, forKey: "lift.rest.status")
    store.set(Date().timeIntervalSince1970 * 1000, forKey: "lift.rest.statusAt")
    return text
  }

  private func save(endsAtMs: Double, totalSec: Int, body: String?) {
    store.set(endsAtMs, forKey: "lift.rest.endsAt")
    store.set(totalSec, forKey: "lift.rest.totalSec")
    if let body = body { store.set(body, forKey: "lift.rest.body") }
  }
}
