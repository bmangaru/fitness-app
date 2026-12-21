import ExpoModulesCore
import MediaPlayer
import UIKit

/// Music shared across Brian's apps (Commute, Lift…). Plays a playlist from the iPhone's own
/// music library with a no-repeat shuffle that is ONE list across every app in the App Group.
/// Keep this file identical in every app: copy the whole modules/suite-music folder.
public class SuiteMusicModule: Module {
  // Music state
  private var musicPlaylist: String?
  private var musicOrder: [String] = []
  private var musicPositions: [String: Int] = [:]
  private var musicObservers: [NSObjectProtocol] = []

  /// This app's name as shown under its icon ("Commute", "Lift"), for messages.
  private static var appName: String {
    (Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String)
      ?? (Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String) ?? "this app"
  }

  public func definition() -> ModuleDefinition {
    Name("SuiteMusic")

    Events("onMusicChange")

    OnStartObserving {
      DispatchQueue.main.async { self.startMusicObserving() }
    }

    OnStopObserving {
      DispatchQueue.main.async { self.stopMusicObserving() }
    }

    // ---------------- Music ----------------

    AsyncFunction("musicAuthorize") { () async -> String in
      let status: MPMediaLibraryAuthorizationStatus = await withCheckedContinuation { cont in
        MPMediaLibrary.requestAuthorization { cont.resume(returning: $0) }
      }
      switch status {
      case .authorized: return "authorized"
      case .denied: return "denied"
      case .restricted: return "restricted"
      default: return "notDetermined"
      }
    }

    Function("musicPlaylists") { () -> [String] in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return [] }
      let lists = (MPMediaQuery.playlists().collections as? [MPMediaPlaylist]) ?? []
      return lists.compactMap { $0.name }.filter { !$0.isEmpty }
    }

    /// Plays the playlist, continuing the saved shuffle order. restart = start a fresh shuffle.
    /// Resolves once the music is actually playing (or after a few seconds of trying).
    AsyncFunction("musicPlay") { (playlist: String, restart: Bool, promise: Promise) in
      do {
        try self.play(playlist: playlist, restart: restart)
      } catch {
        promise.reject("ERR_MUSIC", error.localizedDescription)
        return
      }
      self.startPlayback {
        promise.resolve(self.musicState(includeArtwork: true))
      }
    }.runOnQueue(.main)

    AsyncFunction("musicControl") { (action: String) -> [String: Any] in
      let player = MPMusicPlayerController.systemMusicPlayer
      switch action {
      case "pause": player.pause()
      case "resume": player.play()
      case "next": player.skipToNextItem()
      case "previous":
        if player.currentPlaybackTime > 5 { player.skipToBeginning() } else { player.skipToPreviousItem() }
      default: break
      }
      return self.musicState(includeArtwork: false)
    }.runOnQueue(.main)

    AsyncFunction("musicState") { (includeArtwork: Bool) -> [String: Any] in
      return self.musicState(includeArtwork: includeArtwork)
    }.runOnQueue(.main)
  }

  // ---------------- Music helpers ----------------

  /// Shared with your other apps (App Group), so the no-repeat shuffle is one list across all of
  /// them: songs heard in Commute won't come up again in the fitness app, and the other way round.
  static let appGroup = "group.com.brianmangaru.music"
  private let store = UserDefaults(suiteName: SuiteMusicModule.appGroup) ?? .standard
  private static let lastPlaylistKey = "music.lastPlaylist"

  private func orderKey(_ playlist: String) -> String { "music.\(playlist.lowercased()).order" }
  private func indexKey(_ playlist: String) -> String { "music.\(playlist.lowercased()).index" }

  /// Commute's place from before the shared storage, moved over once (does nothing in other apps).
  private func moveOldPlace(_ playlist: String) {
    guard store.stringArray(forKey: orderKey(playlist)) == nil else { return }
    let old = UserDefaults.standard
    let name = playlist.lowercased()
    guard let order = old.stringArray(forKey: "commute.music.\(name).order") else { return }
    store.set(order, forKey: orderKey(playlist))
    store.set(old.integer(forKey: "commute.music.\(name).index"), forKey: indexKey(playlist))
  }

  /// The shuffle as saved (maybe by another app), loaded into memory.
  private func loadSaved(_ playlist: String) {
    moveOldPlace(playlist)
    let order = store.stringArray(forKey: orderKey(playlist)) ?? []
    musicPlaylist = playlist
    musicOrder = order
    musicPositions = Dictionary(uniqueKeysWithValues: order.enumerated().map { ($1, $0) })
  }

  private func play(playlist: String, restart: Bool) throws {
    guard MPMediaLibrary.authorizationStatus() == .authorized else {
      throw NSError(domain: "SuiteMusic", code: 10, userInfo: [NSLocalizedDescriptionKey: "Music access is off. Turn it on in Settings › \(SuiteMusicModule.appName)."])
    }
    let lists = (MPMediaQuery.playlists().collections as? [MPMediaPlaylist]) ?? []
    guard let match = lists.first(where: { ($0.name ?? "").caseInsensitiveCompare(playlist) == .orderedSame }) else {
      throw NSError(domain: "SuiteMusic", code: 11, userInfo: [NSLocalizedDescriptionKey: "No playlist named \"\(playlist)\" in your Music library."])
    }
    // Only songs stored on the phone.
    let items = match.items.filter { !$0.isCloudItem }
    guard !items.isEmpty else {
      throw NSError(domain: "SuiteMusic", code: 12, userInfo: [NSLocalizedDescriptionKey: "\"\(playlist)\" has no downloaded songs."])
    }
    var byId: [String: MPMediaItem] = [:]
    for item in items { byId[String(item.persistentID)] = item }
    let ids = Set(byId.keys)

    moveOldPlace(playlist)
    var order = store.stringArray(forKey: orderKey(playlist)) ?? []
    var index = store.integer(forKey: indexKey(playlist))
    // Music may have kept playing after an app closed, so the saved number can be behind.
    // If the song playing now is further along the shuffle, pick up from there.
    if let id = MPMusicPlayerController.systemMusicPlayer.nowPlayingItem.map({ String($0.persistentID) }),
       let pos = order.firstIndex(of: id), pos > index {
      index = pos
    }

    if restart || order.isEmpty {
      order = Array(ids).shuffled()
      index = 0
    } else {
      // Keep your place: drop deleted songs, slip new songs into the part you haven't heard yet.
      let played = order.prefix(index).filter { ids.contains($0) }
      var rest = order.dropFirst(index).filter { ids.contains($0) }
      for id in ids.subtracting(order) { rest.insert(id, at: Int.random(in: 0...rest.count)) }
      order = Array(played) + rest
      index = played.count
      if index >= order.count {
        // Heard them all: start a new round.
        order = Array(ids).shuffled()
        index = 0
      }
    }
    store.set(order, forKey: orderKey(playlist))
    store.set(index, forKey: indexKey(playlist))
    store.set(playlist, forKey: SuiteMusicModule.lastPlaylistKey)

    musicPlaylist = playlist
    musicOrder = order
    musicPositions = Dictionary(uniqueKeysWithValues: order.enumerated().map { ($1, $0) })

    let player = MPMusicPlayerController.systemMusicPlayer
    player.shuffleMode = .off
    player.repeatMode = .none
    player.setQueue(with: MPMediaItemCollection(items: order[index...].compactMap { byId[$0] }))
  }

  /// Loads the queue, then presses play until iOS reports it's playing. A play() sent right
  /// after setQueue can be ignored, especially while another app is opening.
  private func startPlayback(done: @escaping () -> Void) {
    let player = MPMusicPlayerController.systemMusicPlayer
    var finished = false
    let finish: () -> Void = {
      if finished { return }
      finished = true
      done()
    }
    player.prepareToPlay { _ in
      DispatchQueue.main.async { self.keepPlaying(player, triesLeft: 10, finish) }
    }
    // If loading never reports back, try anyway.
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
      if !finished { self.keepPlaying(player, triesLeft: 4, finish) }
    }
  }

  private func keepPlaying(_ player: MPMusicPlayerController, triesLeft: Int, _ finish: @escaping () -> Void) {
    if player.playbackState != .playing { player.play() }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
      if player.playbackState == .playing || triesLeft <= 1 {
        finish()
      } else {
        self.keepPlaying(player, triesLeft: triesLeft - 1, finish)
      }
    }
  }

  /// Remembers which song you're on, so the next play (in any of your apps) picks up there.
  /// Reads the saved shuffle fresh, in case your other app started a new round meanwhile.
  private func noteNowPlaying() {
    guard let playlist = musicPlaylist ?? store.string(forKey: SuiteMusicModule.lastPlaylistKey) else { return }
    loadSaved(playlist)
    guard let id = MPMusicPlayerController.systemMusicPlayer.nowPlayingItem.map({ String($0.persistentID) }),
          let pos = musicPositions[id] else { return }
    store.set(pos, forKey: indexKey(playlist))
  }

  private func musicState(includeArtwork: Bool) -> [String: Any] {
    let player = MPMusicPlayerController.systemMusicPlayer
    var state: [String: Any] = ["isPlaying": player.playbackState == .playing]
    let position = player.currentPlaybackTime
    state["position"] = position.isFinite ? position : 0
    if let item = player.nowPlayingItem {
      state["title"] = item.title ?? "Unknown song"
      state["artist"] = item.artist ?? ""
      state["duration"] = item.playbackDuration
      let id = String(item.persistentID)
      if let pos = musicPositions[id] {
        state["index"] = pos + 1
        state["total"] = musicOrder.count
      }
      if includeArtwork,
         let image = item.artwork?.image(at: CGSize(width: 240, height: 240)),
         let data = image.jpegData(compressionQuality: 0.75) {
        state["artwork"] = "data:image/jpeg;base64," + data.base64EncodedString()
      }
    }
    if let playlist = musicPlaylist { state["playlist"] = playlist }
    return state
  }

  private func startMusicObserving() {
    guard musicObservers.isEmpty else { return }
    let player = MPMusicPlayerController.systemMusicPlayer
    player.beginGeneratingPlaybackNotifications()
    // Catch up with songs that played while this app was closed.
    noteNowPlaying()
    let center = NotificationCenter.default
    musicObservers.append(center.addObserver(forName: .MPMusicPlayerControllerNowPlayingItemDidChange, object: player, queue: .main) { [weak self] _ in
      guard let self = self else { return }
      self.noteNowPlaying()
      self.sendEvent("onMusicChange", self.musicState(includeArtwork: true))
    })
    musicObservers.append(center.addObserver(forName: .MPMusicPlayerControllerPlaybackStateDidChange, object: player, queue: .main) { [weak self] _ in
      guard let self = self else { return }
      self.sendEvent("onMusicChange", self.musicState(includeArtwork: false))
    })
  }

  private func stopMusicObserving() {
    musicObservers.forEach { NotificationCenter.default.removeObserver($0) }
    musicObservers.removeAll()
    MPMusicPlayerController.systemMusicPlayer.endGeneratingPlaybackNotifications()
  }
}
