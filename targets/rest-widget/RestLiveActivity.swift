import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

// Lift's colours (same as the app and Commute).
private let bg = Color(red: 0x0E / 255, green: 0x11 / 255, blue: 0x16 / 255)
private let card = Color(red: 0x26 / 255, green: 0x2C / 255, blue: 0x36 / 255)
private let text = Color(red: 0xF2 / 255, green: 0xF4 / 255, blue: 0xF7 / 255)
private let sub = Color(red: 0x9A / 255, green: 0xA4 / 255, blue: 0xB2 / 255)
private let blue = Color(red: 0x5A / 255, green: 0xA9 / 255, blue: 0xFF / 255)
private let green = Color(red: 0x34 / 255, green: 0xC7 / 255, blue: 0x59 / 255)

/// The rest countdown: a card on the Lock Screen, and only the time in the Dynamic Island.
struct RestLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RestActivityAttributes.self) { context in
      LockScreenRest(context: context)
        .activityBackgroundTint(bg)
        .activitySystemActionForegroundColor(text)
    } dynamicIsland: { context in
      DynamicIsland {
        // Shown only if you press and hold the island.
        DynamicIslandExpandedRegion(.bottom) {
          LockScreenRest(context: context).padding(.top, 4)
        }
      } compactLeading: {
        EmptyView()
      } compactTrailing: {
        IslandTime(state: context.state, stale: context.isStale)
      } minimal: {
        IslandTime(state: context.state, stale: context.isStale)
      }
    }
  }
}

/// Just the time, as small as the island allows.
private struct IslandTime: View {
  let state: RestActivityAttributes.ContentState
  let stale: Bool
  var body: some View {
    if stale || state.endsAt <= Date() {
      Image(systemName: "checkmark").foregroundColor(green).font(.caption2.bold())
    } else {
      Text(timerInterval: min(Date(), state.endsAt)...state.endsAt, countsDown: true)
        .monospacedDigit()
        .font(.caption2.bold())
        .foregroundColor(blue)
        .frame(maxWidth: 40)
    }
  }
}

private struct LockScreenRest: View {
  let context: ActivityViewContext<RestActivityAttributes>

  var body: some View {
    let state = context.state
    let start = state.endsAt.addingTimeInterval(-Double(max(1, state.totalSec)))
    let over = context.isStale || state.endsAt <= Date()

    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        VStack(alignment: .leading, spacing: 2) {
          Text(over ? "Rest over" : "Resting")
            .font(.caption.weight(.semibold))
            .textCase(.uppercase)
            .foregroundColor(sub)
          Text(context.attributes.title)
            .font(.headline)
            .foregroundColor(text)
            .lineLimit(1)
          Text(context.attributes.subtitle)
            .font(.subheadline)
            .foregroundColor(sub)
            .lineLimit(1)
        }
        Spacer()
        if over {
          Text("Go")
            .font(.system(size: 34, weight: .bold, design: .rounded))
            .foregroundColor(green)
        } else {
          Text(timerInterval: min(Date(), state.endsAt)...state.endsAt, countsDown: true)
            .font(.system(size: 34, weight: .bold, design: .rounded))
            .monospacedDigit()
            .foregroundColor(text)
            .multilineTextAlignment(.trailing)
            .frame(maxWidth: 120, alignment: .trailing)
        }
      }

      if !over {
        ProgressView(timerInterval: start...state.endsAt, countsDown: true, label: { EmptyView() }, currentValueLabel: { EmptyView() })
          .tint(blue)

        if #available(iOS 17.0, *) {
          HStack(spacing: 8) {
            Button(intent: AdjustRestIntent(seconds: -30)) { pill("−30") }
            Button(intent: AdjustRestIntent(seconds: 30)) { pill("+30") }
            Spacer()
            Button(intent: SkipRestIntent()) { pill("Skip", color: blue) }
          }
          .buttonStyle(.plain)
        }
      }
    }
    .padding(16)
  }

  private func pill(_ label: String, color: Color = text) -> some View {
    Text(label)
      .font(.subheadline.weight(.bold))
      .foregroundColor(color)
      .padding(.horizontal, 16)
      .padding(.vertical, 8)
      .background(card)
      .clipShape(Capsule())
  }
}
