import SwiftUI
import WidgetKit

@main
struct RestWidgetBundle: WidgetBundle {
  var body: some Widget {
    RestLiveActivity()
    // Rides and walks (Round 20). The widget's deployment target is 16.2, which this card needs.
    RideLiveActivity()
  }
}
