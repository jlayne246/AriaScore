import ExpoModulesCore
import AVFoundation
import Foundation

public class AriaScoreAudioModule: Module {
  private let lock = NSLock()
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let toneEngine = AVAudioEngine()
  private let tonePlayer = AVAudioPlayerNode()
  private var toneAttached = false
  private let keyboardEngine = AVAudioEngine()
  private var voices: [Int: AVAudioPlayerNode] = [:]
  private var voiceOrder: [Int] = []
  private let rate: Double = 48000
  private var attached = false

  public func definition() -> ModuleDefinition {
    Name("AriaScoreAudio")
    AsyncFunction("startMetronome") { (bpm: Int, beats: Int, subdivision: Int, accent: Bool, volume: Double) in
      try self.startPattern(bpm: bpm, beats: beats, subdivision: subdivision, accentMask: accent ? 1 : 0, volume: volume)
    }
    AsyncFunction("startMetronomePattern") { (bpm: Int, beats: Int, subdivision: Int, accentMask: Int, volume: Double) in
      try self.startPattern(bpm: bpm, beats: beats, subdivision: subdivision, accentMask: accentMask, volume: volume)
    }
    AsyncFunction("stopMetronome") {
      self.lock.lock(); defer { self.lock.unlock() }
      self.stopLocked()
    }
    AsyncFunction("setMetronomeVolume") { (volume: Double) in
      self.lock.lock(); defer { self.lock.unlock() }
      self.player.volume = Float(max(0, min(1, volume)))
    }
    AsyncFunction("metronomeFrame") { () -> Double in
      self.lock.lock(); defer { self.lock.unlock() }
      guard self.player.isPlaying, let nodeTime = self.player.lastRenderTime,
            let time = self.player.playerTime(forNodeTime: nodeTime) else { return -1 }
      return Double(time.sampleTime)
    }
    AsyncFunction("playTone") { (frequency: Double, duration: Double, volume: Double, piano: Bool) in
      self.lock.lock(); defer { self.lock.unlock() }
      try self.playToneLocked(frequency: frequency, duration: duration, volume: volume, piano: piano)
    }
    AsyncFunction("stopTone") {
      self.lock.lock(); defer { self.lock.unlock() }
      self.stopToneLocked()
    }
    AsyncFunction("noteOn") { (note: Int, frequency: Double, volume: Double) in
      self.lock.lock(); defer { self.lock.unlock() }
      try self.noteOnLocked(note: note, frequency: frequency, volume: volume)
    }
    AsyncFunction("noteOff") { (note: Int) in
      self.lock.lock(); defer { self.lock.unlock() }
      self.noteOffLocked(note)
    }
    AsyncFunction("allNotesOff") {
      self.lock.lock(); defer { self.lock.unlock() }
      self.allNotesOffLocked()
    }
    OnDestroy {
      self.lock.lock(); defer { self.lock.unlock() }
      self.stopLocked()
      self.stopToneLocked()
      self.allNotesOffLocked()
    }
  }
  private func startPattern(bpm: Int, beats: Int, subdivision: Int, accentMask: Int, volume: Double) throws {
      self.lock.lock()
      defer { self.lock.unlock() }
      guard (20...300).contains(bpm), (1...12).contains(beats), (1...4).contains(subdivision), (0...1).contains(volume), accentMask >= 0, accentMask < (1 << beats) else {
        throw NSError(domain: "AriaScoreAudio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid metronome settings."])
      }
      self.stopLocked()
      let length = Int((self.rate * 60 * Double(beats) / Double(bpm)).rounded())
      guard let format = AVAudioFormat(standardFormatWithSampleRate: self.rate, channels: 1),
            let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(length)),
            let samples = buffer.floatChannelData?[0] else {
        throw NSError(domain: "AriaScoreAudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "Unable to allocate audio buffer."])
      }
      buffer.frameLength = AVAudioFrameCount(length)
      for i in 0..<length { samples[i] = 0 }
      for step in 0..<(beats * subdivision) {
        let start = Int((Double(step) * Double(length) / Double(beats * subdivision)).rounded())
        let downbeat = step % subdivision == 0 && (accentMask & (1 << (step / subdivision))) != 0
        let main = step % subdivision == 0
        let frequency: Double = downbeat ? 1800 : main ? 1200 : 800
        let gain: Double = downbeat ? 0.8 : main ? 0.55 : 0.28
        for i in 0..<min(Int(self.rate * 0.025), length - start) {
          let t = Double(i) / self.rate
          let envelope = min(1, Double(i) / 48) * exp(-t * 180)
          samples[start+i] = Float(sin(2 * Double.pi * frequency * t) * envelope * gain)
        }
      }
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
      try session.setActive(true)
      do {
        if !self.attached {
          self.engine.attach(self.player)
          self.engine.connect(self.player, to: self.engine.mainMixerNode, format: format)
          self.attached = true
        }
        self.player.volume = Float(volume)
        self.engine.prepare()
        try self.engine.start()
        self.player.scheduleBuffer(buffer, at: nil, options: [.loops], completionHandler: nil)
        self.player.play()
      } catch {
        self.stopLocked()
        throw error
      }
  }
  private func playToneLocked(frequency: Double, duration: Double, volume: Double, piano: Bool) throws {
    guard (16...5000).contains(frequency), (0.05...30).contains(duration), (0...1).contains(volume) else {
      throw NSError(domain: "AriaScoreAudio", code: 3, userInfo: [NSLocalizedDescriptionKey: "Invalid pitch settings."])
    }
    stopToneLocked()
    let length = Int((rate * duration).rounded())
    guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1),
          let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(length)),
          let samples = buffer.floatChannelData?[0] else {
      throw NSError(domain: "AriaScoreAudio", code: 4, userInfo: [NSLocalizedDescriptionKey: "Unable to allocate pitch buffer."])
    }
    buffer.frameLength = AVAudioFrameCount(length)
    for i in 0..<length {
      let t = Double(i) / rate
      let edge = min(1, min(t / 0.008, Double(length - 1 - i) / rate / 0.035))
      let phase = 2 * Double.pi * frequency * t
      let signal = piano ? (0.72 * sin(phase) + 0.20 * sin(2 * phase) + 0.08 * sin(3 * phase)) * exp(-3 * t) : sin(phase)
      samples[i] = Float(signal * edge * 0.45)
    }
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
    try session.setActive(true)
    do {
      if !toneAttached {
        toneEngine.attach(tonePlayer)
        toneEngine.connect(tonePlayer, to: toneEngine.mainMixerNode, format: format)
        toneAttached = true
      }
      tonePlayer.volume = Float(volume)
      toneEngine.prepare()
      try toneEngine.start()
      tonePlayer.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
      tonePlayer.play()
    } catch {
      stopToneLocked()
      throw error
    }
  }
  private func noteOnLocked(note: Int, frequency: Double, volume: Double) throws {
    guard (0...127).contains(note), (16...5000).contains(frequency), (0...1).contains(volume) else {
      throw NSError(domain:"AriaScoreAudio",code:5,userInfo:[NSLocalizedDescriptionKey:"Invalid keyboard note."])
    }
    noteOffLocked(note)
    if voiceOrder.count >= 8, let first=voiceOrder.first { noteOffLocked(first) }
    let cycles=max(1,Int((frequency*0.12).rounded()))
    let length=Int((rate*Double(cycles)/frequency).rounded())
    guard let format=AVAudioFormat(standardFormatWithSampleRate:rate,channels:1),
          let buffer=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:AVAudioFrameCount(length)),
          let samples=buffer.floatChannelData?[0] else {
      throw NSError(domain:"AriaScoreAudio",code:6,userInfo:[NSLocalizedDescriptionKey:"Unable to allocate voice."])
    }
    buffer.frameLength=AVAudioFrameCount(length)
    for i in 0..<length {
      let phase=2*Double.pi*Double(cycles)*Double(i)/Double(length)
      samples[i]=Float((0.72*sin(phase)+0.20*sin(2*phase)+0.08*sin(3*phase))*0.09)
    }
    let session=AVAudioSession.sharedInstance()
    try session.setCategory(.playback,mode:.default,options:[.mixWithOthers])
    try session.setActive(true)
    let voice=AVAudioPlayerNode()
    keyboardEngine.attach(voice)
    keyboardEngine.connect(voice,to:keyboardEngine.mainMixerNode,format:format)
    do {
      if !keyboardEngine.isRunning { try keyboardEngine.start() }
      voice.volume=Float(volume)
      voice.scheduleBuffer(buffer,at:nil,options:[.loops],completionHandler:nil)
      voice.play()
      voices[note]=voice
      voiceOrder.append(note)
    } catch {
      keyboardEngine.detach(voice)
      throw error
    }
  }
  private func noteOffLocked(_ note:Int) {
    guard let voice=voices.removeValue(forKey:note) else {return}
    voiceOrder.removeAll{$0==note}
    voice.stop()
    keyboardEngine.detach(voice)
    if voices.isEmpty {keyboardEngine.stop()}
  }
  private func allNotesOffLocked() {
    for note in Array(voices.keys) {noteOffLocked(note)}
    keyboardEngine.stop()
  }
  private func stopToneLocked() {
    tonePlayer.stop()
    if toneEngine.isRunning { toneEngine.stop() }
    toneEngine.reset()
  }
  private func stopLocked() {
    if player.isPlaying { player.stop() }
    if engine.isRunning { engine.stop() }
    engine.reset()
  }
}
