import ActivityKit
import SwiftUI
import WidgetKit

// Lift's colours (same as the app and the rest card).
private func rgb(_ hex: UInt32) -> Color {
  Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
}
private let bg = rgb(0x0E1116)
private let text = rgb(0xF2F4F7)
private let sub = rgb(0xC7CED8)
private let faint = rgb(0x9AA4B2)
private let blue = rgb(0x5AA9FF)
private let amber = rgb(0xF2C14E)
private let amberDeep = rgb(0x332B14)
private let green = rgb(0x34C759)
private let greenText = rgb(0x4ADE80)
private let greenStrip = rgb(0x13281B)

/// A ride or walk on the Lock Screen. Three looks: riding (distance big, moving time, average,
/// climb and the last mile split), paused (amber, how long you've been stopped, no speed), and done
/// (green, with the totals). Distance is the big number because it's always right.
@available(iOS 16.2, *)
struct RideLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RideActivityAttributes.self) { context in
      RideCard(kind: context.attributes.kind, state: context.state)
        .padding(14)
        .activityBackgroundTint(context.state.done ? greenStrip : bg)
        .activitySystemActionForegroundColor(text)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.bottom) {
          RideCard(kind: context.attributes.kind, state: context.state).padding(.top, 4)
        }
      } compactLeading: {
        Image(systemName: context.attributes.kind == "walk" ? "figure.walk" : "bicycle")
          .foregroundColor(context.state.paused ? amber : blue)
          .font(.caption2.bold())
      } compactTrailing: {
        Text(String(format: "%.1f", context.state.miles))
          .monospacedDigit()
          .font(.caption2.bold())
          .foregroundColor(context.state.paused ? amber : text)
      } minimal: {
        Image(systemName: context.attributes.kind == "walk" ? "figure.walk" : "bicycle")
          .foregroundColor(context.state.paused ? amber : blue)
          .font(.caption2.bold())
      }
    }
  }
}

@available(iOS 16.2, *)
private struct RideCard: View {
  let kind: String
  let state: RideActivityAttributes.ContentState

  private var sport: String { kind == "walk" ? "Walk" : "Ride" }
  private var symbol: String { kind == "walk" ? "figure.walk" : "bicycle" }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      // Header: what's happening on the left, the distance big on the right.
      HStack(alignment: .top) {
        HStack(spacing: 7) {
          if state.done {
            Image(systemName: "checkmark.circle.fill").foregroundColor(green).font(.system(size: 18))
            Text("\(sport) done").font(.system(size: 15, weight: .bold)).foregroundColor(greenText)
          } else if state.paused {
            Image(systemName: "pause.circle.fill").foregroundColor(amber).font(.system(size: 18))
            Text("Paused").font(.system(size: 15, weight: .bold)).foregroundColor(amber)
          } else {
            Image(systemName: symbol).foregroundColor(blue).font(.system(size: 17, weight: .semibold))
            Text(sport).font(.system(size: 15, weight: .bold)).foregroundColor(sub)
          }
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text(String(format: "%.1f", state.miles)).font(.system(size: 36, weight: .heavy)).foregroundColor(text).monospacedDigit()
            Text("mi").font(.system(size: 15, weight: .semibold)).foregroundColor(faint)
          }
          if !state.done {
            Text("DISTANCE").font(.system(size: 9, weight: .heavy)).kerning(0.6).foregroundColor(faint)
          }
        }
      }

      if state.done {
        HStack {
          Text("\(clock(state.movingSec)) moving").foregroundColor(sub)
          Spacer()
          Text("\(state.speedText.replacingOccurrences(of: " avg", with: "")) · \(Int(state.climbFt.rounded())) ft").foregroundColor(sub)
        }
        .font(.system(size: 14))
      } else if state.paused {
        HStack {
          Text("\(clock(state.movingSec)) moving").foregroundColor(sub)
          Spacer()
          if let at = state.pausedAt {
            (Text("Stopped ") + Text(timerInterval: at...Date.distantFuture, countsDown: false))
              .foregroundColor(amber).fontWeight(.bold).monospacedDigit()
          } else {
            Text("Stopped").foregroundColor(amber).fontWeight(.bold)
          }
        }
        .font(.system(size: 14))
        Text("Starts again when you move").font(.system(size: 13)).foregroundColor(faint)
      } else {
        HStack {
          // The moving clock runs by itself between updates.
          (Text(timerInterval: state.movingFrom...Date.distantFuture, countsDown: false) + Text(" moving"))
            .foregroundColor(sub).monospacedDigit()
          Spacer()
          Text(state.speedText).foregroundColor(text).fontWeight(.semibold)
        }
        .font(.system(size: 14))
        HStack {
          Text("\(Int(state.climbFt.rounded())) ft climb")
          Spacer()
          if !state.splitText.isEmpty { Text(state.splitText) }
        }
        .font(.system(size: 13))
        .foregroundColor(faint)
      }
    }
  }

  private func clock(_ sec: Double) -> String {
    let s = max(0, Int(sec.rounded()))
    if s >= 3600 { return String(format: "%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60) }
    return String(format: "%d:%02d", s / 60, s % 60)
  }
}
