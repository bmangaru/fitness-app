import ActivityKit
import Foundation

/// The ride or walk on the Lock Screen. Same shape as RideActivityAttributes in
/// modules/lift-ride/ios/LiftRideModule.swift: iOS matches the two by name, so keep them identical.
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
