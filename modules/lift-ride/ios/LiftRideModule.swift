import ActivityKit
import CoreLocation
import CoreMotion
import ExpoModulesCore
import Foundation
#if canImport(WeatherKit)
import WeatherKit
#endif

/// Same shape as RideActivityAttributes in targets/rest-widget/_shared/RideShared.swift.
/// iOS matches the two by name, so keep them identical, field for field.
@available(iOS 16.1, *)
struct RideActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    /// Distance so far: the big number.
    var miles: Double
    /// Moving time so far, and "now minus moving time" so the card's clock can run by itself.
    var movingSec: Double
    var movingFrom: Date
    /// Stopped (by itself at a stop, or with Pause), and since when.
    var paused: Bool
    var pausedAt: Date?
    /// "13.0 mph avg" for a ride, "18:56 /mi avg" for a walk.
    var speedText: String
    var climbFt: Double
    /// "Mile 6: 4:38", or "" before the first mile.
    var splitText: String
    /// Finished: the green "Ride done" look.
    var done: Bool
  }

  /// "ride" or "walk".
  var kind: String
}

/// Outdoor rides and walks: GPS, barometer, steps, auto-pause, the Lock Screen card and Apple Weather.
public class LiftRideModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LiftRide")

    /// Starts tracking. Call it from Start, while Lift is on screen: that's what lets iOS keep the
    /// location coming in the background with only "While Using".
    AsyncFunction("start") { (kind: String) -> String in
      RideTracker.shared.start(kind)
    }.runOnQueue(.main)

    AsyncFunction("pause") { () in RideTracker.shared.setManualPause(true) }.runOnQueue(.main)
    AsyncFunction("resume") { () in RideTracker.shared.setManualPause(false) }.runOnQueue(.main)

    /// Where the ride is now (distance, moving time, paused, climb, steps…).
    Function("state") { () -> [String: Any] in
      onMain { RideTracker.shared.snapshot() }
    }

    /// The clean points from index `from` on: [lat, lng, time ms, altitude m, speed m/s].
    Function("points") { (from: Int) -> [[Double]] in
      onMain { RideTracker.shared.points(from: from) }
    }

    /// Stops tracking, turns the card green ("Ride done") and returns everything.
    AsyncFunction("finish") { () -> [String: Any] in
      RideTracker.shared.finish()
    }.runOnQueue(.main)

    /// Stops tracking and removes the card (Discard).
    AsyncFunction("cancel") { () in RideTracker.shared.cancel() }.runOnQueue(.main)

    Function("isActivityEnabled") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }

    /// Apple Weather now, and when rain starts in the next 3 hours (if it does).
    AsyncFunction("weather") { (lat: Double, lng: Double) async throws -> [String: Any] in
      #if canImport(WeatherKit)
      guard #available(iOS 16.0, *) else { throw NSError(domain: "LiftRide", code: 2) }
      let service = WeatherService.shared
      let weather = try await service.weather(for: CLLocation(latitude: lat, longitude: lng))
      let current = weather.currentWeather
      let now = Date()
      let soon = weather.hourlyForecast.forecast.filter { $0.date > now.addingTimeInterval(-1800) && $0.date < now.addingTimeInterval(3 * 3600) }
      let rain = soon.first { $0.precipitationChance >= 0.5 && $0.precipitation != Precipitation.none }
      var result: [String: Any] = [
        "tempF": current.temperature.converted(to: .fahrenheit).value,
        "windMph": current.wind.speed.converted(to: .milesPerHour).value,
        "condition": current.condition.description,
        "symbol": current.symbolName,
      ]
      if let rain { result["rainAt"] = max(now, rain.date).timeIntervalSince1970 * 1000 }
      // Apple requires showing its Weather mark and a link to its data sources.
      if let attribution = try? await service.attribution {
        result["attributionLogo"] = attribution.combinedMarkDarkURL.absoluteString
        result["attributionUrl"] = attribution.legalPageURL.absoluteString
      }
      return result
      #else
      throw NSError(domain: "LiftRide", code: 1)
      #endif
    }
  }
}

/// The tracker changes only on the main thread; reads from JavaScript hop over to it, so a read
/// never meets a half-written list.
private func onMain<T>(_ f: () -> T) -> T {
  Thread.isMainThread ? f() : DispatchQueue.main.sync(execute: f)
}

/// Follows one ride or walk at a time. Runs on the main thread.
final class RideTracker: NSObject, CLLocationManagerDelegate {
  static let shared = RideTracker()

  private let manager = CLLocationManager()
  private let altimeter = CMAltimeter()
  private let pedometer = CMPedometer()
  private var ticker: Timer?

  private var kind = "ride"
  private var running = false
  private var manualPaused = false
  private var autoPaused = false
  private var pausedAt: Date?
  private var startedAt = Date()
  private var endedAt: Date?

  /// Clean points: [lat, lng, time ms, altitude m, speed m/s].
  private var track: [[Double]] = []
  private var last: CLLocation?
  private var distanceM = 0.0
  private var movingSec = 0.0
  private var lastMoveAt = Date()

  // Climb: the barometer when the phone has one (much steadier than GPS altitude).
  private var hasBaro = false
  private var baseAlt: Double?
  private var relAlt = 0.0
  private var altRef: Double?
  private var climbM = 0.0

  private var steps = 0
  private var cadence = 0.0

  // Mile splits for the card.
  private var nextSplitM = 1609.344
  private var splitStartMoving = 0.0
  private var splitText = ""

  private var lastPush = Date.distantPast
  private var pushedMiles = 0.0
  private var cardStatus = "not started"

  /// Ride: moving above 1.5 m/s (3.4 mph); walk: above 0.5 m/s. Faster jumps than these are GPS errors.
  private var moveSpeed: Double { kind == "ride" ? 1.5 : 0.5 }
  private var maxSpeed: Double { kind == "ride" ? 30 : 8 }

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyBest
    manager.distanceFilter = 5
    manager.activityType = .fitness
    manager.pausesLocationUpdatesAutomatically = false
  }

  // MARK: Start, pause, finish

  func start(_ kind: String) -> String {
    stopAll()
    self.kind = kind == "walk" ? "walk" : "ride"
    running = true
    manualPaused = false
    autoPaused = false
    pausedAt = nil
    startedAt = Date()
    endedAt = nil
    track = []
    last = nil
    distanceM = 0
    movingSec = 0
    lastMoveAt = Date()
    baseAlt = nil
    relAlt = 0
    altRef = nil
    climbM = 0
    steps = 0
    cadence = 0
    nextSplitM = 1609.344
    splitStartMoving = 0
    splitText = ""
    pushedMiles = 0

    let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String] ?? []
    if modes.contains("location") {
      manager.allowsBackgroundLocationUpdates = true
      manager.showsBackgroundLocationIndicator = true
    }
    manager.startUpdatingLocation()

    hasBaro = CMAltimeter.isRelativeAltitudeAvailable()
    if hasBaro {
      altimeter.startRelativeAltitudeUpdates(to: .main) { [weak self] data, _ in
        guard let self, let data, self.running else { return }
        self.relAlt = data.relativeAltitude.doubleValue
        self.countClimb(self.relAlt, step: 1)
      }
    }
    if CMPedometer.isStepCountingAvailable() {
      pedometer.startUpdates(from: startedAt) { [weak self] data, _ in
        guard let data else { return }
        DispatchQueue.main.async {
          guard let self, self.running else { return }
          self.steps = data.numberOfSteps.intValue
          if let c = data.currentCadence?.doubleValue { self.cadence = c * 60 }
        }
      }
    }

    // Auto-pause: no movement for 6 seconds. A timer, because no location comes while you stand still.
    ticker = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
      guard let self, self.running, !self.manualPaused, !self.autoPaused else { return }
      if Date().timeIntervalSince(self.lastMoveAt) > 6 {
        self.autoPaused = true
        self.pausedAt = self.lastMoveAt.addingTimeInterval(2)
        self.push(force: true)
      }
    }

    cardStatus = startCard()
    return cardStatus
  }

  func setManualPause(_ on: Bool) {
    guard running else { return }
    manualPaused = on
    if on {
      pausedAt = Date()
    } else {
      autoPaused = false
      pausedAt = nil
      lastMoveAt = Date()
      last = nil // don't count the gap while paused as distance
    }
    push(force: true)
  }

  func finish() -> [String: Any] {
    let snap = snapshot()
    var result = snap
    result["points"] = track
    endedAt = Date()
    stopAll()
    running = false
    if #available(iOS 16.2, *) {
      let c = content(done: true)
      for activity in Activity<RideActivityAttributes>.activities {
        Task { await activity.end(ActivityContent(state: c, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(15 * 60))) }
      }
    }
    return result
  }

  func cancel() {
    stopAll()
    running = false
    if #available(iOS 16.2, *) {
      for activity in Activity<RideActivityAttributes>.activities {
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
      }
    }
  }

  private func stopAll() {
    ticker?.invalidate()
    ticker = nil
    manager.stopUpdatingLocation()
    manager.allowsBackgroundLocationUpdates = false
    altimeter.stopRelativeAltitudeUpdates()
    pedometer.stopUpdates()
  }

  // MARK: Reading

  func snapshot() -> [String: Any] {
    let now = endedAt ?? Date()
    var s: [String: Any] = [
      "running": running,
      "kind": kind,
      "startedAt": startedAt.timeIntervalSince1970 * 1000,
      "totalSec": now.timeIntervalSince(startedAt),
      "distanceM": distanceM,
      "movingSec": movingSec,
      "paused": manualPaused || autoPaused,
      "autoPaused": autoPaused && !manualPaused,
      "climbM": climbM,
      "hasBaro": hasBaro,
      "steps": steps,
      "cadence": cadence,
      "count": track.count,
      "card": cardStatus,
    ]
    if let p = pausedAt { s["pausedAt"] = p.timeIntervalSince1970 * 1000 }
    if let l = last {
      s["lat"] = l.coordinate.latitude
      s["lng"] = l.coordinate.longitude
      s["speed"] = max(0, l.speed)
    }
    return s
  }

  func points(from: Int) -> [[Double]] {
    guard from >= 0, from < track.count else { return [] }
    return Array(track[from...])
  }

  // MARK: Following the ride

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard running else { return }
    for loc in locations {
      // Bad points make GPS distance wrong: drop anything less accurate than 20 m.
      guard loc.horizontalAccuracy >= 0, loc.horizontalAccuracy <= 20 else { continue }
      if baseAlt == nil, loc.verticalAccuracy > 0, loc.verticalAccuracy < 20 { baseAlt = loc.altitude - relAlt }
      if !hasBaro, loc.verticalAccuracy > 0, loc.verticalAccuracy < 15 { countClimb(loc.altitude, step: 3) }
      guard let prev = last else {
        last = loc
        if !manualPaused { append(loc) }
        continue
      }
      let dt = loc.timestamp.timeIntervalSince(prev.timestamp)
      guard dt > 0 else { continue }
      let d = loc.distance(from: prev)
      let v = d / dt
      // An impossible jump is a GPS error: skip the point.
      guard v <= maxSpeed else { continue }
      last = loc
      if manualPaused { continue }
      let moving = v >= moveSpeed || loc.speed >= moveSpeed
      if moving {
        distanceM += d
        movingSec += min(dt, 30)
        lastMoveAt = loc.timestamp
        if autoPaused {
          autoPaused = false
          pausedAt = nil
          push(force: true)
        }
        while distanceM >= nextSplitM {
          let n = Int((nextSplitM / 1609.344).rounded())
          splitText = "Mile \(n): \(RideTracker.clock(movingSec - splitStartMoving))"
          splitStartMoving = movingSec
          nextSplitM += 1609.344
        }
      } else if v >= 0.4 {
        // Slow creeping (walking a bike up a curb): counts as distance, not moving time.
        distanceM += d
      }
      append(loc)
      // Update the card when something visible changed (a twentieth of a mile), at most every 10 seconds.
      if distanceM / 1609.344 - pushedMiles >= 0.05 { push(force: false) }
    }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

  private func append(_ loc: CLLocation) {
    let alt = hasBaro ? (baseAlt ?? 0) + relAlt : loc.altitude
    track.append([loc.coordinate.latitude, loc.coordinate.longitude, loc.timestamp.timeIntervalSince1970 * 1000, alt, max(0, loc.speed)])
  }

  /// Adds up only the rises, ignoring changes smaller than `step` metres (noise).
  private func countClimb(_ alt: Double, step: Double) {
    guard let ref = altRef else {
      altRef = alt
      return
    }
    let delta = alt - ref
    if delta >= step {
      if !manualPaused { climbM += delta }
      altRef = alt
    } else if delta <= -step {
      altRef = alt
    }
  }

  // MARK: The card

  private func startCard() -> String {
    guard #available(iOS 16.2, *) else { return "needs iOS 16.2" }
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "Live Activities are off for Lift" }
    for activity in Activity<RideActivityAttributes>.activities {
      Task { await activity.end(nil, dismissalPolicy: .immediate) }
    }
    do {
      _ = try Activity.request(
        attributes: RideActivityAttributes(kind: kind),
        content: ActivityContent(state: content(done: false), staleDate: nil),
        pushType: nil
      )
      return "on"
    } catch {
      return "didn't start: \(error.localizedDescription)"
    }
  }

  @available(iOS 16.1, *)
  private func content(done: Bool) -> RideActivityAttributes.ContentState {
    let miles = distanceM / 1609.344
    let speedText: String
    if kind == "walk" {
      speedText = miles >= 0.05 ? "\(RideTracker.clock(movingSec / miles)) /mi avg" : "— /mi avg"
    } else {
      let mph = movingSec > 0 ? (distanceM / movingSec) * 2.23694 : 0
      speedText = String(format: "%.1f mph avg", mph)
    }
    return RideActivityAttributes.ContentState(
      miles: miles,
      movingSec: movingSec,
      movingFrom: Date().addingTimeInterval(-movingSec),
      paused: (manualPaused || autoPaused) && !done,
      pausedAt: pausedAt,
      speedText: speedText,
      climbFt: climbM * 3.28084,
      splitText: splitText,
      done: done
    )
  }

  private func push(force: Bool) {
    guard force || Date().timeIntervalSince(lastPush) >= 10 else { return }
    lastPush = Date()
    pushedMiles = distanceM / 1609.344
    guard #available(iOS 16.2, *) else { return }
    let c = content(done: false)
    for activity in Activity<RideActivityAttributes>.activities where activity.activityState == .active {
      Task { await activity.update(ActivityContent(state: c, staleDate: nil)) }
    }
  }

  static func clock(_ sec: Double) -> String {
    let s = max(0, Int(sec.rounded()))
    if s >= 3600 { return String(format: "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60) }
    return String(format: "%d:%02d", s / 60, s % 60)
  }
}
