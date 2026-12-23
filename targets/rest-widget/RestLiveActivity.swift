import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

// Lift's colours (same as the app and Commute).
private func rgb(_ hex: UInt32) -> Color {
  Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
}
private let bg = rgb(0x0E1116)
private let card = rgb(0x262C36)
private let tileBg = rgb(0x1A1F27)
private let text = rgb(0xF2F4F7)
private let sub = rgb(0xC3CAD5)
private let faint = rgb(0x9AA4B2)
private let blue = rgb(0x5AA9FF)
private let blueSolid = rgb(0x1F6FEB)
private let blueTile = rgb(0x17294A)
private let green = rgb(0x34C759)
private let greenText = rgb(0x4ADE80)
private let greenStrip = rgb(0x13281B)

/// The rest countdown: a card on the Lock Screen, and only the time in the Dynamic Island.
/// The card has three looks: resting (countdown and buttons), resting after an exercise's last set
/// ("How was it?" with four faces, then the answer), and rest over (green, with today's target).
struct RestLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RestActivityAttributes.self) { context in
      // Rest over: the whole card turns dark green, so it looks different at a glance.
      LockScreenRest(context: context)
        .activityBackgroundTint(context.isStale || context.state.endsAt <= Date() ? greenStrip : bg)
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
    let over = context.isStale || state.endsAt <= Date()
    let asking = !state.ask.isEmpty && state.answer.isEmpty
    Group {
      if over {
        RestOver(state: state, asking: asking)
      } else {
        Resting(state: state, asking: asking)
      }
    }
    .padding(14)
  }
}

// ---------------- Resting ----------------

private struct Resting: View {
  let state: RestActivityAttributes.ContentState
  let asking: Bool

  var body: some View {
    let start = state.endsAt.addingTimeInterval(-Double(max(1, state.totalSec)))
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .center, spacing: 12) {
        Tile(systemName: "dumbbell.fill", color: blue, background: blueTile)
        VStack(alignment: .leading, spacing: 1) {
          Text(asking ? "How was \(state.ask)?" : state.title)
            .font(.system(size: 17, weight: .bold))
            .foregroundColor(text)
            .lineLimit(1)
          Text(asking ? "\(state.title) · \(state.subtitle)" : state.subtitle)
            .font(.system(size: 15))
            .foregroundColor(sub)
            .lineLimit(1)
        }
        Spacer(minLength: 4)
        Text(timerInterval: min(Date(), state.endsAt)...state.endsAt, countsDown: true)
          .font(.system(size: 44, weight: .heavy, design: .rounded))
          .monospacedDigit()
          .foregroundColor(.white)
          .multilineTextAlignment(.trailing)
          .frame(maxWidth: 118, alignment: .trailing)
      }

      ProgressView(timerInterval: start...state.endsAt, countsDown: true, label: { EmptyView() }, currentValueLabel: { EmptyView() })
        .tint(blue)

      if #available(iOS 17.0, *) {
        if asking {
          Faces(suggest: state.lines["suggest"] ?? "")
        } else {
          if !state.answer.isEmpty {
            Answered(state: state)
          }
          HStack(spacing: 8) {
            // Fixed widths: −30 and +30 the same size, Skip takes the rest.
            Button(intent: AdjustRestIntent(seconds: -30)) { BigButton(label: "−30", unit: "sec", width: 88) }
            Button(intent: AdjustRestIntent(seconds: 30)) { BigButton(label: "+30", unit: "sec", width: 88) }
            Button(intent: SkipRestIntent()) { BigButton(label: "Skip rest", fill: blueSolid) }
          }
          .buttonStyle(.plain)
        }
      }
    }
  }
}

// ---------------- Rest over ----------------

private struct RestOver: View {
  let state: RestActivityAttributes.ContentState
  let asking: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 12) {
        Tile(systemName: "play.fill", color: bg, background: green)
        VStack(alignment: .leading, spacing: 1) {
          Text(state.overTitle)
            .font(.system(size: 24, weight: .heavy))
            .foregroundColor(greenText)
            .lineLimit(1)
            .minimumScaleFactor(0.7)
          Text(state.overSub)
            .font(.system(size: 15))
            .foregroundColor(sub)
            .lineLimit(1)
        }
        Spacer(minLength: 0)
      }

      // The target comes first here: the push that turns the card green can't know about
      // a face tapped in the meantime, so the faces only show when there's no target.
      if state.target.isEmpty && asking {
        if #available(iOS 17.0, *) {
          Faces(suggest: state.lines["suggest"] ?? "")
        }
      } else if !state.target.isEmpty {
        HStack(spacing: 8) {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text("TRY").font(.system(size: 13, weight: .bold)).foregroundColor(rgb(0x9AE6B4))
            Text(state.target)
              .font(.system(size: 28, weight: .heavy))
              .monospacedDigit()
              .foregroundColor(.white)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
            if !state.last.isEmpty {
              Text(state.last).font(.system(size: 12)).foregroundColor(faint).lineLimit(1)
            }
            Spacer(minLength: 0)
          }
          .padding(.horizontal, 12)
          .frame(height: 46)
          .background(Color.black.opacity(0.35))
          .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))

          if #available(iOS 17.0, *) {
            Button(intent: AdjustRestIntent(seconds: 30)) {
              VStack(spacing: 0) {
                Text("+30").font(.system(size: 17, weight: .heavy)).foregroundColor(text)
                Text("sec more").font(.system(size: 11, weight: .semibold)).foregroundColor(faint)
              }
              .frame(width: 74, height: 46)
              .background(card)
              .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(.plain)
          }
        }
      }
    }
  }
}

// ---------------- Pieces ----------------

private struct Tile: View {
  let systemName: String
  let color: Color
  let background: Color
  var body: some View {
    Image(systemName: systemName)
      .font(.system(size: 18, weight: .bold))
      .foregroundColor(color)
      .frame(width: 40, height: 40)
      .background(background)
      .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
  }
}

private struct BigButton: View {
  let label: String
  var unit: String? = nil
  var fill: Color = card
  /// Fixed width, or nil to fill the space left.
  var width: CGFloat? = nil
  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 3) {
      Text(label).font(.system(size: 17, weight: .heavy)).foregroundColor(text).lineLimit(1)
      if let unit = unit {
        Text(unit).font(.system(size: 12, weight: .semibold)).foregroundColor(faint).lineLimit(1)
      }
    }
    .frame(minWidth: width, maxWidth: width ?? .infinity)
    .frame(height: 42)
    .background(fill)
    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
  }
}

/// The four faces as buttons. Tapping one saves the answer without opening Lift. The face Lift
/// suggests from your reps gets a blue ring, a blue name and a small SUGGESTED tag; you still pick.
@available(iOS 17.0, *)
private struct Faces: View {
  let suggest: String
  var body: some View {
    HStack(spacing: 6) {
      ForEach(restFeels) { f in
        let on = f.id == suggest
        Button(intent: FeelIntent(feel: f.id)) {
          VStack(spacing: 3) {
            FaceView(id: f.id, size: 30)
              .padding(2)
              .overlay(Circle().stroke(on ? blue : Color.clear, lineWidth: 2.5))
            Text(f.label).font(.system(size: 11, weight: .bold)).foregroundColor(on ? blue : sub).lineLimit(1).minimumScaleFactor(0.8)
          }
          .frame(maxWidth: .infinity)
          .padding(.vertical, 6)
          .background(tileBg)
          .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
          .overlay(alignment: .top) {
            if on {
              Text("SUGGESTED")
                .font(.system(size: 8, weight: .heavy))
                .kerning(0.4)
                .foregroundColor(ink)
                .padding(.horizontal, 5)
                .padding(.vertical, 1.5)
                .background(blue)
                .clipShape(Capsule())
                // Sits on the tile's top edge, so every tile keeps the same height.
                .offset(y: -6)
            }
          }
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// "Just right · next time Chest Press 110 × 11"
private struct Answered: View {
  let state: RestActivityAttributes.ContentState
  var body: some View {
    let label = restFeels.first(where: { $0.id == state.answer })?.label ?? "Just right"
    HStack(spacing: 8) {
      FaceView(id: state.answer, size: 22)
      (Text(label).bold().foregroundColor(text) + Text(" · \(state.lines[state.answer] ?? "")").foregroundColor(faint))
        .font(.system(size: 14))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
  }
}

// ---------------- Faces ----------------
// The same drawings as the app (src/components/Face.tsx) on Pen Parentis' 48 × 48 grid. They
// stand still here: the Lock Screen doesn't allow continuous animation.

private let ink = rgb(0x0E1116)

private struct FaceView: View {
  let id: String
  let size: CGFloat

  var body: some View {
    let u = size / 48
    ZStack {
      Circle().fill(faceColor).frame(width: 40 * u, height: 40 * u)
      Circle().stroke(ink, lineWidth: 2 * u).frame(width: 40 * u, height: 40 * u)
      FaceLines(id: id).stroke(ink, style: StrokeStyle(lineWidth: 2.4 * u, lineCap: .round, lineJoin: .round))
      FaceFill(id: id).fill(ink)
      if id == "pushed" {
        FaceDrop().fill(rgb(0x5FA0D0))
      }
    }
    .frame(width: size, height: size)
  }

  private var faceColor: Color {
    switch id {
    case "easy": return rgb(0x8FCBF2)
    case "pushed": return rgb(0xFFB25B)
    case "much": return rgb(0xF28A7C)
    default: return rgb(0x9BE08A)
    }
  }
}

private extension Path {
  mutating func line(_ a: CGPoint, _ b: CGPoint) {
    move(to: a)
    addLine(to: b)
  }
}

private struct FaceLines: Shape {
  let id: String
  func path(in r: CGRect) -> Path {
    let u = r.width / 48
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * u, y: y * u) }
    var path = Path()
    switch id {
    case "easy":
      path.move(to: p(15, 21)); path.addQuadCurve(to: p(21, 21), control: p(18, 18))
      path.move(to: p(27, 21)); path.addQuadCurve(to: p(33, 21), control: p(30, 18))
      path.move(to: p(17, 29)); path.addQuadCurve(to: p(31, 29), control: p(24, 35))
    case "pushed":
      path.move(to: p(15, 17)); path.addLine(to: p(20, 20)); path.addLine(to: p(15, 23))
      path.move(to: p(33, 17)); path.addLine(to: p(28, 20)); path.addLine(to: p(33, 23))
      path.addRect(CGRect(x: 16 * u, y: 29 * u, width: 16 * u, height: 6 * u))
      for x in [20, 24, 28] as [CGFloat] { path.line(p(x, 29), p(x, 35)) }
    case "much":
      path.line(p(15, 17), p(21, 23)); path.line(p(21, 17), p(15, 23))
      path.line(p(27, 17), p(33, 23)); path.line(p(33, 17), p(27, 23))
      path.move(to: p(16, 32))
      path.addQuadCurve(to: p(20, 32), control: p(18, 30))
      path.addQuadCurve(to: p(24, 32), control: p(22, 34))
      path.addQuadCurve(to: p(28, 32), control: p(26, 30))
      path.addQuadCurve(to: p(32, 32), control: p(30, 34))
    default: // just right
      path.line(p(15, 14), p(21, 15.5)); path.line(p(33, 14), p(27, 15.5))
      path.move(to: p(16, 28)); path.addQuadCurve(to: p(32, 28), control: p(24, 36))
    }
    return path
  }
}

private struct FaceFill: Shape {
  let id: String
  func path(in r: CGRect) -> Path {
    let u = r.width / 48
    var path = Path()
    if id == "right" || id.isEmpty {
      path.addEllipse(in: CGRect(x: 16 * u, y: 17.8 * u, width: 4.4 * u, height: 4.4 * u))
      path.addEllipse(in: CGRect(x: 27.6 * u, y: 17.8 * u, width: 4.4 * u, height: 4.4 * u))
    }
    return path
  }
}

private struct FaceDrop: Shape {
  func path(in r: CGRect) -> Path {
    let u = r.width / 48
    var path = Path()
    path.move(to: CGPoint(x: 39 * u, y: 9 * u))
    path.addQuadCurve(to: CGPoint(x: 39 * u, y: 16 * u), control: CGPoint(x: 35 * u, y: 14 * u))
    path.addQuadCurve(to: CGPoint(x: 39 * u, y: 9 * u), control: CGPoint(x: 43 * u, y: 14 * u))
    path.closeSubpath()
    return path
  }
}
