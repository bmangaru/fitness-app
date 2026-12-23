import ActivityKit
import AVFoundation
import ExpoModulesCore
import Foundation
import UserNotifications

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
  /// Watches the running card for its push token and hands it to the push server.
  private var tokenWatch: Task<Void, Never>?
  private var lastOp: Task<Void, Never>?
  private let opLock = NSLock()

  /// Runs card changes one after another, in the order Lift asked for them. Without this, an
  /// "end the old card" still waiting on the network could end the new card that started after it.
  private func inOrder<T>(_ op: @escaping () async -> T) async -> T {
    opLock.lock()
    let previous = lastOp
    let task = Task<T, Never> {
      await previous?.value
      return await op()
    }
    lastOp = Task { _ = await task.value }
    opLock.unlock()
    return await task.value
  }

  public func definition() -> ModuleDefinition {
    Name("LiftRest")

    /// info: the card's text (title, subtitle, …), body for the "Rest over" notification, endsAt in ms.
    /// Each field is read on its own with a default, so one odd field can't stop the card.
    /// Returns what happened, which is also saved for Setup's "Lock Screen card" row.
    AsyncFunction("start") { (info: [String: Any], body: String, endsAtMs: Double, totalSec: Int) async -> String in
      return await self.inOrder {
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
        self.tokenWatch?.cancel()
        self.store.set("", forKey: "lift.push.token")
        let content = ActivityContent(state: state, staleDate: state.endsAt)
        let attributes = RestActivityAttributes(workout: "lift")
        // With the push server set up, ask Apple for a push token so the card can be turned
        // green on time. If that's refused, start the card without it.
        let wantsPush = !(self.store.string(forKey: "lift.push.key") ?? "").isEmpty
        do {
          let activity: Activity<RestActivityAttributes>
          if wantsPush, let withPush = try? Activity.request(attributes: attributes, content: content, pushType: .token) {
            activity = withPush
            self.tokenWatch = Task {
              for await data in activity.pushTokenUpdates {
                let token = data.map { String(format: "%02x", $0) }.joined()
                UserDefaults(suiteName: "group.com.brianmangaru.music")?.set(token, forKey: "lift.push.token")
                let now = activity.content.state
                if now.endsAt > Date() { await PushClient.schedule(state: now, at: now.endsAt) }
              }
            }
          } else {
            activity = try Activity.request(attributes: attributes, content: content, pushType: nil)
          }
          _ = activity
          return self.status(wantsPush ? "Started, with push" : "Started")
        } catch {
          return self.status("iOS refused it: \(error.localizedDescription)")
        }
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
      await self.inOrder {
        self.save(endsAtMs: endsAtMs, totalSec: totalSec, body: nil)
        guard #available(iOS 16.2, *) else { return }
        let endsAt = Date(timeIntervalSince1970: endsAtMs / 1000)
        for activity in Activity<RestActivityAttributes>.activities {
          var state = activity.content.state
          state.endsAt = endsAt
          state.totalSec = totalSec
          await activity.update(ActivityContent(state: state, staleDate: endsAt))
          if endsAt > Date() { await PushClient.schedule(state: state, at: endsAt) } else { await PushClient.cancel() }
        }
      }
    }

    /// Answered in the app: the card swaps its faces for the answer.
    AsyncFunction("answer") { (feel: String) async in
      await self.inOrder {
        guard #available(iOS 16.2, *) else { return }
        for activity in Activity<RestActivityAttributes>.activities {
          var state = activity.content.state
          guard !state.ask.isEmpty else { continue }
          state.answer = feel
          await activity.update(ActivityContent(state: state, staleDate: state.endsAt))
          if state.endsAt > Date() { await PushClient.schedule(state: state, at: state.endsAt) }
        }
      }
    }

    AsyncFunction("end") { () async in
      await self.inOrder {
        self.store.set(0.0, forKey: "lift.rest.endsAt")
        self.tokenWatch?.cancel()
        if #available(iOS 16.2, *) {
          for activity in Activity<RestActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
          }
        }
        await PushClient.cancel()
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

    /// True when sound goes to headphones (wired, AirPods or other Bluetooth), not the speaker.
    Function("headphones") { () -> Bool in
      let wanted: [AVAudioSession.Port] = [.headphones, .bluetoothA2DP, .bluetoothLE, .bluetoothHFP, .usbAudio]
      return AVAudioSession.sharedInstance().currentRoute.outputs.contains { wanted.contains($0.portType) }
    }

    /// A short two-note ding, mixed over your music (which dips for a moment). Made in code, so
    /// there's no sound file. Plays even on silent, so Lift only calls it with headphones in.
    AsyncFunction("ding") { () async in
      await Ding.shared.play()
    }

    /// The push server's address, Lift's key and a random phone id. An empty key turns push off.
    Function("configurePush") { (url: String, key: String, device: String) in
      self.store.set(url, forKey: "lift.push.url")
      self.store.set(key, forKey: "lift.push.key")
      self.store.set(device, forKey: "lift.push.device")
    }

    /// What happened the last time Lift talked to the push server.
    Function("pushStatus") { () -> [String: Any] in
      return [
        "sent": self.store.string(forKey: "lift.push.sent") ?? "",
        "at": self.store.double(forKey: "lift.push.sentAt"),
        "hasToken": !(self.store.string(forKey: "lift.push.token") ?? "").isEmpty,
      ]
    }

    // ---------------- iCloud backup ----------------
    // Lift's own folder in your iCloud Drive (iCloud Drive › Lift). Files only: nothing else.

    /// True when you're signed in to iCloud with iCloud Drive on.
    Function("icloudAvailable") { () -> Bool in
      return FileManager.default.ubiquityIdentityToken != nil
    }

    /// Saves the backup; the one before it is kept as "(previous)". Returns "Saved" or why not.
    AsyncFunction("icloudWrite") { (name: String, text: String) async -> String in
      guard let dir = LiftRestModule.icloudDocs() else { return "iCloud Drive is off on this iPhone" }
      let file = dir.appendingPathComponent(name)
      let previous = dir.appendingPathComponent(name.replacingOccurrences(of: ".json", with: " (previous).json"))
      do {
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        // Keep the last one too, at most every few hours, so a bad save can't wipe a good one.
        if FileManager.default.fileExists(atPath: file.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: file.path),
           let modified = attrs[.modificationDate] as? Date,
           Date().timeIntervalSince(modified) > 6 * 3600 {
          try? FileManager.default.removeItem(at: previous)
          try? FileManager.default.copyItem(at: file, to: previous)
        }
        try text.write(to: file, atomically: true, encoding: .utf8)
        return "Saved"
      } catch {
        return "Couldn't save: \(error.localizedDescription)"
      }
    }

    /// Reads a backup, downloading it from iCloud first if needed (up to about 15 seconds).
    AsyncFunction("icloudRead") { (name: String) async -> String? in
      guard let dir = LiftRestModule.icloudDocs() else { return nil }
      let file = dir.appendingPathComponent(name)
      let fm = FileManager.default
      try? fm.startDownloadingUbiquitousItem(at: file)
      for _ in 0..<30 {
        if let text = try? String(contentsOf: file, encoding: .utf8), !text.isEmpty { return text }
        try? await Task.sleep(nanoseconds: 500_000_000)
      }
      return nil
    }

    Function("isEnabled") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }
  }

  /// iCloud Drive › Lift (the app's Documents folder in its iCloud container), or nil when iCloud is off.
  private static func icloudDocs() -> URL? {
    guard let root = FileManager.default.url(forUbiquityContainerIdentifier: nil) else { return nil }
    return root.appendingPathComponent("Documents", isDirectory: true)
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

/// Same as PushClient in targets/rest-widget/_shared/RestShared.swift (this is a separate module).
enum PushClient {
  private static let store = UserDefaults(suiteName: "group.com.brianmangaru.music") ?? .standard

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
    if ok { UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["rest-timer"]) }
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

/// Plays the rest-over ding through the current audio route.
@MainActor
final class Ding {
  static let shared = Ding()
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private var buffer: AVAudioPCMBuffer?

  private init() {
    engine.attach(player)
  }

  private func makeBuffer(format: AVAudioFormat) -> AVAudioPCMBuffer? {
    let rate = format.sampleRate
    let seconds = 0.9
    let frames = AVAudioFrameCount(rate * seconds)
    guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return nil }
    buf.frameLength = frames
    // Two soft bell notes (C6 then G6), each fading out.
    let notes: [(start: Double, freq: Double)] = [(0, 1046.5), (0.16, 1568.0)]
    for ch in 0..<Int(format.channelCount) {
      guard let data = buf.floatChannelData?[ch] else { continue }
      for i in 0..<Int(frames) {
        let t = Double(i) / rate
        var v = 0.0
        for n in notes where t >= n.start {
          let u = t - n.start
          let env = min(1, u / 0.005) * exp(-u * 6)
          v += sin(2 * .pi * n.freq * u) * env * 0.28 + sin(2 * .pi * n.freq * 2 * u) * env * 0.05
        }
        data[i] = Float(v)
      }
    }
    return buf
  }

  private var filePlayer: AVAudioPlayer?

  func play() async {
    let session = AVAudioSession.sharedInstance()
    // Lift's ding-ding (the same sound as the Lock Screen alert), bundled by the build.
    if let url = Bundle.main.url(forResource: "rest-bell", withExtension: "wav"), let p = try? AVAudioPlayer(contentsOf: url) {
      do {
        try session.setCategory(.playback, mode: .default, options: [.mixWithOthers, .duckOthers])
        try session.setActive(true)
        filePlayer = p
        p.play()
        try await Task.sleep(nanoseconds: UInt64((p.duration + 0.2) * 1_000_000_000))
        p.stop()
        filePlayer = nil
        try session.setActive(false, options: .notifyOthersOnDeactivation)
      } catch {
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
      }
      return
    }
    do {
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers, .duckOthers])
      try session.setActive(true)
      let format = engine.mainMixerNode.outputFormat(forBus: 0)
      if buffer == nil || buffer?.format != format {
        engine.disconnectNodeOutput(player)
        engine.connect(player, to: engine.mainMixerNode, format: format)
        buffer = makeBuffer(format: format)
      }
      guard let buffer = buffer else { return }
      if !engine.isRunning { try engine.start() }
      player.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
      player.play()
      try await Task.sleep(nanoseconds: 1_000_000_000)
      player.stop()
      engine.stop()
      // Let the music come back to full volume.
      try session.setActive(false, options: .notifyOthersOnDeactivation)
    } catch {
      try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
  }
}
