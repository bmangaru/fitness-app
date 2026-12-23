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
let restFeels = [RestFeel(id: "easy", label: "Easy"), RestFeel(id: "right", label: "Just right"), RestFeel(id: "pushed", label: "All out"), RestFeel(id: "much", label: "Too much")]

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
      await PushClient.schedule(state: state, at: endsAt)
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
      // The push at the end of rest carries the whole card, so it must know the answer too.
      if state.endsAt > Date() { await PushClient.schedule(state: state, at: state.endsAt) }
    }
  }

  /// Ends the rest now: the card goes away and no "Rest over" alert comes.
  @available(iOS 16.2, *)
  /// Skip rest: the card stays and turns to "Time for set 3 · try 110 × 10" right away.
  /// Lift sees the rest ended now and closes the card when you open it.
  static func skip() async {
    let now = Date()
    RestStore.endsAtMs = now.timeIntervalSince1970 * 1000
    UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [restNotificationId])
    for activity in Activity<RestActivityAttributes>.activities {
      var state = activity.content.state
      state.endsAt = now
      await activity.update(ActivityContent(state: state, staleDate: now))
    }
    // Already showing "Time for set 3": the push server has nothing left to do.
    await PushClient.cancel()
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

// ---------------- Push server ----------------
// Lift's Cloudflare Worker (push-server/) turns the card green the moment rest ends, using Apple's
// push service, so it doesn't wait for iOS to redraw it. Same code as in modules/lift-rest. The app
// saves the server's address, Lift's key and a random phone id in the App Group; the card's push
// token is saved when iOS hands it over. Without a key, nothing is sent and the card works as before.

enum PushClient {
  private static let store = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

  /// Ask the server to send this card at `at`. Dates in it go out Apple-style, as ActivityKit reads them.
  /// Ask the server to send this card at `at`. Dates in it go out Apple-style, as ActivityKit reads them.
  /// The push carries an alert (wakes the screen, Lift's ding-ding), so once the server has it, the
  /// phone's own "Rest over" alert is taken back: one alert, not two.
  @available(iOS 16.1, *)
  static func schedule(state: RestActivityAttributes.ContentState, at: Date) async {
    guard let stateData = try? JSONEncoder().encode(state), let stateObject = try? JSONSerialization.jsonObject(with: stateData) else { return }
    let token = store.string(forKey: "lift.push.token") ?? ""
    guard !token.isEmpty else { return }
    let ms = at.timeIntervalSince1970 * 1000
    let body = state.target.isEmpty ? state.overSub : "Try \(state.target) · \(state.overSub)"
    let alert: [String: String] = ["title": state.overTitle.isEmpty ? "Rest over" : state.overTitle, "body": body, "sound": "rest-bell.wav"]
    let ok = await post("/schedule", [
      "token": token,
      "updates": [["at": ms, "state": stateObject, "staleDate": ms, "alert": alert]],
    ])
    if ok { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [restNotificationId]) }
  }

  static func cancel() async {
    _ = await post("/cancel", [:])
  }

  /// True when the server answered 200.
  @discardableResult
  private static func post(_ path: String, _ extra: [String: Any]) async -> Bool {
    let base = store.string(forKey: "lift.push.url") ?? ""
    let key = store.string(forKey: "lift.push.key") ?? ""
    let device = store.string(forKey: "lift.push.device") ?? ""
    guard !base.isEmpty, !key.isEmpty, !device.isEmpty, let url = URL(string: base + path) else { return false }
    var body: [String: Any] = ["app": "lift", "device": device]
    for (k, v) in extra { body[k] = v }
    guard let data = try? JSONSerialization.data(withJSONObject: body) else { return false }
    var request = URLRequest(url: url, timeoutInterval: 10)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue(key, forHTTPHeaderField: "X-Suite-Key")
    request.httpBody = data
    let result: String
    var ok = false
    if let reply = try? await URLSession.shared.data(for: request), let http = reply.1 as? HTTPURLResponse {
      ok = http.statusCode == 200
      result = ok ? "Server got it" : "Server said \(http.statusCode)"
    } else {
      result = "Couldn't reach the server"
    }
    store.set(result, forKey: "lift.push.sent")
    store.set(Date().timeIntervalSince1970 * 1000, forKey: "lift.push.sentAt")
    return ok
  }
}
