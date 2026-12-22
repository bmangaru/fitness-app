// Shared by the Lift app and its Lock Screen widget (files in _shared are built into both).
// Holds the rest countdown's Live Activity data, the saved rest state in the App Group,
// and the Lock Screen buttons (−30 / +30 / Skip and the "How was it?" faces), which run inside
// the app without opening it.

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
    /// "Chest Press" or "Next: Lateral Raises"
    var title: String
    /// "Set 3 next · try 110 × 10"
    var subtitle: String
    /// When rest is over: "Time for set 3"
    var overTitle: String
    /// "Chest Press · rested 1:30"
    var overSub: String
    /// "110 × 10", or empty
    var target: String
    /// "last time 110 × 9", or empty
    var last: String
    /// The exercise to ask "How was it?" about, or empty.
    var ask: String
    /// The face picked ("easy", "right", "pushed", "much"), or empty.
    var answer: String
    /// What each answer means for next time.
    var lines: [String: String]
  }

  /// One card per workout.
  var workout: String
}

/// The faces, in order.
struct RestFeel: Identifiable, Sendable {
  let id: String
  let label: String
}
let restFeels = [RestFeel(id: "easy", label: "Easy"), RestFeel(id: "right", label: "Just right"), RestFeel(id: "pushed", label: "Pushed"), RestFeel(id: "much", label: "Too much")]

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
  /// A face tapped on the Lock Screen, and which exercise it was for ("workoutId:index").
  static var feel: String {
    get { defaults.string(forKey: "lift.rest.feel") ?? "" }
    set { defaults.set(newValue, forKey: "lift.rest.feel") }
  }
  static var feelFor: String {
    get { defaults.string(forKey: "lift.rest.feelFor") ?? "" }
    set { defaults.set(newValue, forKey: "lift.rest.feelFor") }
  }
  /// The exercise the card is asking about right now ("workoutId:index"), or empty.
  static var askId: String {
    get { defaults.string(forKey: "lift.rest.askId") ?? "" }
    set { defaults.set(newValue, forKey: "lift.rest.askId") }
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
  /// After rest is over, "+30 sec more" starts a new 30-second rest.
  @available(iOS 16.2, *)
  static func adjust(by seconds: Int) async {
    let now = Date().timeIntervalSince1970 * 1000
    var ends: Double
    if RestStore.endsAtMs > now {
      ends = RestStore.endsAtMs + Double(seconds) * 1000
      if ends <= now + 1000 {
        await skip()
        return
      }
      RestStore.totalSec = max(RestStore.totalSec, Int(((ends - now) / 1000).rounded()))
    } else {
      guard seconds > 0 else { return }
      ends = now + Double(seconds) * 1000
      RestStore.totalSec = seconds
    }
    RestStore.endsAtMs = ends
    let endsAt = Date(timeIntervalSince1970: ends / 1000)
    for activity in Activity<RestActivityAttributes>.activities {
      var state = activity.content.state
      state.endsAt = endsAt
      state.totalSec = RestStore.totalSec
      await activity.update(ActivityContent(state: state, staleDate: endsAt))
    }
    scheduleNotification(in: (ends - now) / 1000)
  }

  /// A face picked on the Lock Screen: saved for the app, and the card shows what it means.
  @available(iOS 16.2, *)
  static func answer(_ feel: String) async {
    let askId = RestStore.askId
    guard !askId.isEmpty else { return }
    RestStore.feel = feel
    RestStore.feelFor = askId
    for activity in Activity<RestActivityAttributes>.activities {
      var state = activity.content.state
      guard !state.ask.isEmpty else { continue }
      state.answer = feel
      await activity.update(ActivityContent(state: state, staleDate: state.endsAt))
    }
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
struct FeelIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "How it felt"
  static let isDiscoverable: Bool = false

  @Parameter(title: "Feel")
  var feel: String

  init() {}
  init(feel: String) { self.feel = feel }

  func perform() async throws -> some IntentResult {
    await RestControl.answer(feel)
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
