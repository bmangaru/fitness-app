// Shared by the Lift app and its Lock Screen widget (files in _shared are built into both).
// Holds the rest countdown's Live Activity data, the saved rest state in the App Group,
// and the −30 / +30 / Skip buttons, which run inside the app without opening it.

import ActivityKit
import AppIntents
import Foundation
import UserNotifications

/// What the Lock Screen card shows. Keep identical to the copy in modules/lift-rest.
@available(iOS 16.1, *)
struct RestActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    /// When rest is over.
    var endsAt: Date
    /// Length of this rest, for the progress bar.
    var totalSec: Int
  }

  /// "Bench Press"
  var title: String
  /// "Set 3 next" or "Next up: Lateral Raises"
  var subtitle: String
}

/// The rest in progress, saved in the App Group (the one Lift already has for music, under
/// "lift.rest.*" keys) so the app and the Lock Screen buttons agree.
enum RestStore {
  static let defaults = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

  /// ms since 1970; 0 = no rest running.
  static var endsAtMs: Double {
    get { defaults.double(forKey: "lift.rest.endsAt") }
    set { defaults.set(newValue, forKey: "lift.rest.endsAt") }
  }
  static var totalSec: Int {
    get { defaults.integer(forKey: "lift.rest.totalSec") }
    set { defaults.set(newValue, forKey: "lift.rest.totalSec") }
  }
  /// Notification text for when rest is up ("Bench Press · Set 3 is up").
  static var body: String {
    get { defaults.string(forKey: "lift.rest.body") ?? "Time for your next set" }
    set { defaults.set(newValue, forKey: "lift.rest.body") }
  }
}

/// Same identifier the app uses for its rest notification, so one replaces the other.
let restNotificationId = "rest-timer"

enum RestControl {
  /// Adds (or with a negative number, removes) seconds from the rest that's running.
  @available(iOS 16.2, *)
  static func adjust(by seconds: Int) async {
    let now = Date().timeIntervalSince1970 * 1000
    guard RestStore.endsAtMs > now else { return }
    let ends = RestStore.endsAtMs + Double(seconds) * 1000
    if ends <= now + 1000 {
      await skip()
      return
    }
    RestStore.endsAtMs = ends
    RestStore.totalSec = max(RestStore.totalSec, Int(((ends - now) / 1000).rounded()))
    let state = RestActivityAttributes.ContentState(endsAt: Date(timeIntervalSince1970: ends / 1000), totalSec: RestStore.totalSec)
    for activity in Activity<RestActivityAttributes>.activities {
      await activity.update(ActivityContent(state: state, staleDate: state.endsAt))
    }
    scheduleNotification(in: (ends - now) / 1000)
  }

  /// Ends the rest now: the card goes away and no "Rest over" alert comes.
  @available(iOS 16.2, *)
  static func skip() async {
    RestStore.endsAtMs = 0
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [restNotificationId])
    for activity in Activity<RestActivityAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }

  static func scheduleNotification(in seconds: Double) {
    let content = UNMutableNotificationContent()
    content.title = "Rest over"
    content.body = RestStore.body
    content.sound = .default
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [restNotificationId])
    center.add(UNNotificationRequest(identifier: restNotificationId, content: content, trigger: trigger))
  }
}

// The Lock Screen buttons. LiveActivityIntent runs them in the app, in the background.

@available(iOS 17.0, *)
struct AdjustRestIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Change rest"
  static let isDiscoverable: Bool = false

  @Parameter(title: "Seconds")
  var seconds: Int

  init() {}
  init(seconds: Int) { self.seconds = seconds }

  func perform() async throws -> some IntentResult {
    await RestControl.adjust(by: seconds)
    return .result()
  }
}

@available(iOS 17.0, *)
struct SkipRestIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Skip rest"
  static let isDiscoverable: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    await RestControl.skip()
    return .result()
  }
}
