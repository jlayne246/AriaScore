import ExpoModulesCore
import AVFoundation
import Foundation
import UIKit

public class AriaScoreAudioModule: Module {
  private let lock = NSLock()
  private var epoch=0
  private var observers:[NSObjectProtocol]=[]
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let toneEngine = AVAudioEngine()
  private let tonePlayer = AVAudioPlayerNode()
  private var toneAttached = false
  private let keyboardEngine = AVAudioEngine()
  private var voices: [Int: AVAudioPlayerNode] = [:]
  private var voiceOrder: [Int] = []
  private let tunerEngine=AVAudioEngine()
  private let tunerLock=NSLock()
  private var tunerReading:Double=0
  private var tunerLevelDb:Double = -100
  private var tunerSensitivity=1
  private let calibrationDefaults:[String:Double]=["voiceGain":0.1,"bassBoost":1.6,"bassHarmonics":0.65,"bassCorner":180,"attack":0.008,"strikeDuration":0.8,"strikeDecay":4,"releaseDuration":2.2,"releaseDecay":4.5,"polyphony":8,"gateLow":0.000005,"gateNormal":1.6e-7,"gateHigh":2.5e-8,"yinLow":0.15,"yinNormal":0.22,"yinHigh":0.28,"minHz":16,"maxHz":8000,"candidateMargin":0.035,"confidenceMultiplier":1.5]
  private let calibrationBounds:[String:(Double,Double)]=["voiceGain":(0.03,0.12),"bassBoost":(1,2),"bassHarmonics":(0,0.85),"bassCorner":(80,300),"attack":(0.003,0.05),"strikeDuration":(0.2,3),"strikeDecay":(0.5,12),"releaseDuration":(0.1,8),"releaseDecay":(0.5,12),"polyphony":(1,8),"gateLow":(1e-9,0.001),"gateNormal":(1e-9,0.001),"gateHigh":(1e-9,0.001),"yinLow":(0.05,0.4),"yinNormal":(0.05,0.4),"yinHigh":(0.05,0.4),"minHz":(16,100),"maxHz":(1000,8000),"candidateMargin":(0,0.2),"confidenceMultiplier":(1,2)]
  private var calibration:[String:Double]=["voiceGain":0.1,"bassBoost":1.6,"bassHarmonics":0.65,"bassCorner":180,"attack":0.008,"strikeDuration":0.8,"strikeDecay":4,"releaseDuration":2.2,"releaseDecay":4.5,"polyphony":8,"gateLow":0.000005,"gateNormal":1.6e-7,"gateHigh":2.5e-8,"yinLow":0.15,"yinNormal":0.22,"yinHigh":0.28,"minHz":16,"maxHz":8000,"candidateMargin":0.035,"confidenceMultiplier":1.5]
  private func calibrate(_ values:[String:Double]){
    tunerLock.lock();defer{tunerLock.unlock()}
    calibration=calibrationDefaults.mapValues{$0}
    for (key,range) in calibrationBounds {
      if let value=values[key],value.isFinite{calibration[key]=max(range.0,min(range.1,value))}
    }
  }
  private var tunerActive=false
  private var tunerSamples:[Double]=[]
  private var tunerTapInstalled=false
  private var media: AVAudioPlayer?
  private var rehearsal: AVAudioRecorder?
  private let rate: Double = 48000
  private var attached = false

  public func definition() -> ModuleDefinition {
    Name("AriaScoreAudio")
    AsyncFunction("configureAudio") { (values:[String:Double]) in self.lock.lock();defer{self.lock.unlock()};self.calibrate(values) }
    AsyncFunction("audioEpoch") { () -> Int in self.lock.lock();defer{self.lock.unlock()};return self.epoch }
    OnCreate {self.installObservers()}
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
    AsyncFunction("strikeNote") { (note:Int,frequency:Double,volume:Double) in
      self.lock.lock();defer{self.lock.unlock()}
      try self.noteOnLocked(note:note,frequency:frequency,volume:volume,sustain:false)
    }
    AsyncFunction("noteOff") { (note: Int) in
      self.lock.lock(); defer { self.lock.unlock() }
      self.noteOffLocked(note)
    }
    AsyncFunction("releaseNote") { (note:Int,volume:Double) in
      self.lock.lock();defer{self.lock.unlock()}
      self.releaseNoteLocked(note,volume)
    }
    AsyncFunction("allNotesOff") {
      self.lock.lock(); defer { self.lock.unlock() }
      self.allNotesOffLocked()
    }
    AsyncFunction("requestTunerPermission") { (promise: Promise) in
      AVAudioSession.sharedInstance().requestRecordPermission { allowed in promise.resolve(allowed) }
    }
    AsyncFunction("startTuner") {
      self.lock.lock(); defer {self.lock.unlock()}
      try self.startTunerLocked()
    }
    AsyncFunction("stopTuner") {
      self.lock.lock(); defer {self.lock.unlock()}
      self.stopTunerLocked()
    }
    AsyncFunction("tunerFrequency") { () -> Double in
      self.tunerLock.lock(); defer {self.tunerLock.unlock()}
      return self.tunerReading
    }
    AsyncFunction("tunerLevel") { () -> Double in self.tunerLock.lock();defer{self.tunerLock.unlock()};return self.tunerLevelDb }
    AsyncFunction("setTunerSensitivity") { (level:Int) in self.tunerLock.lock();defer{self.tunerLock.unlock()};self.tunerSensitivity=max(0,min(2,level)) }
    AsyncFunction("loadMedia") { (uri:String) in
      self.lock.lock();defer{self.lock.unlock()}
      try self.loadMediaLocked(uri)
    }
    AsyncFunction("playMedia") { self.lock.lock();defer{self.lock.unlock()}; _ = self.media?.play() }
    AsyncFunction("pauseMedia") { self.lock.lock();defer{self.lock.unlock()}; self.media?.pause() }
    AsyncFunction("seekMedia") { (seconds:Double) in
      self.lock.lock();defer{self.lock.unlock()}
      if let media=self.media {media.currentTime=max(0,min(media.duration,seconds))}
    }
    AsyncFunction("mediaSpeed") { (speed:Double) in
      self.lock.lock();defer{self.lock.unlock()}
      self.media?.rate=Float(max(0.5,min(2,speed)))
    }
    AsyncFunction("mediaStatus") { () -> [String:Any] in
      self.lock.lock();defer{self.lock.unlock()}
      return ["position":self.media?.currentTime ?? 0,"duration":self.media?.duration ?? 0,"playing":self.media?.isPlaying ?? false]
    }
    AsyncFunction("closeMedia") { self.lock.lock();defer{self.lock.unlock()}; self.media?.stop();self.media=nil }
    AsyncFunction("startRecording") { (uri:String) in
      self.lock.lock();defer{self.lock.unlock()}
      try self.startRecordingLocked(uri)
    }
    AsyncFunction("stopRecording") { self.lock.lock();defer{self.lock.unlock()};self.rehearsal?.stop();self.rehearsal=nil }
    OnDestroy {
      self.lock.lock(); defer { self.lock.unlock() }
      self.interruptLocked()
      for token in self.observers {NotificationCenter.default.removeObserver(token)}
      self.observers=[]
    }
  }
  private func installObservers(){
    let center=NotificationCenter.default
    observers.append(center.addObserver(forName:AVAudioSession.interruptionNotification,object:nil,queue:nil){[weak self] notice in
      guard let raw=notice.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,raw==AVAudioSession.InterruptionType.began.rawValue else{return}
      self?.interrupt()
    })
    observers.append(center.addObserver(forName:AVAudioSession.routeChangeNotification,object:nil,queue:nil){[weak self] notice in
      guard let raw=notice.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,raw==AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue else{return}
      self?.interrupt()
    })
    observers.append(center.addObserver(forName:UIApplication.didEnterBackgroundNotification,object:nil,queue:nil){[weak self] _ in self?.interrupt()})
  }
  private func interrupt(){lock.lock();defer{lock.unlock()};interruptLocked()}
  private func interruptLocked(){
    epoch+=1
    stopLocked();stopToneLocked();allNotesOffLocked();stopTunerLocked()
    media?.stop();media=nil;rehearsal?.stop();rehearsal=nil
    try? AVAudioSession.sharedInstance().setActive(false,options:[.notifyOthersOnDeactivation])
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
  private func noteOnLocked(note: Int, frequency: Double, volume: Double, sustain:Bool=true) throws {
    guard (0...127).contains(note), (16...5000).contains(frequency), (0...1).contains(volume) else {
      throw NSError(domain:"AriaScoreAudio",code:5,userInfo:[NSLocalizedDescriptionKey:"Invalid keyboard note."])
    }
    noteOffLocked(note)
    let c=calibration
    while voiceOrder.count >= Int(c["polyphony"]!), let first=voiceOrder.first { noteOffLocked(first) }
    let bass=max(0,min(1,1-frequency/c["bassCorner"]!))
    let boost=1+(c["bassBoost"]!-1)*bass
    let harmonics=c["bassHarmonics"]!*bass
    let gain=min(0.12,c["voiceGain"]!*boost)
    let cycles=max(1,Int((frequency*0.12).rounded()))
    let length=sustain ? Int((rate*Double(cycles)/frequency).rounded()) : Int(rate*c["strikeDuration"]!)
    guard let format=AVAudioFormat(standardFormatWithSampleRate:rate,channels:1),
          let buffer=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:AVAudioFrameCount(length)),
          let samples=buffer.floatChannelData?[0] else {
      throw NSError(domain:"AriaScoreAudio",code:6,userInfo:[NSLocalizedDescriptionKey:"Unable to allocate voice."])
    }
    buffer.frameLength=AVAudioFrameCount(length)
    for i in 0..<length {
      let t=Double(i)/rate
      let phase=sustain ? 2*Double.pi*Double(cycles)*Double(i)/Double(length) : 2*Double.pi*frequency*t
      let envelope=sustain ? 1.0 : min(1,min(t/c["attack"]!,Double(length-i)/rate/0.045))*exp(-c["strikeDecay"]!*t)
      let normal=0.72*sin(phase)+0.20*sin(2*phase)+0.08*sin(3*phase)
      let rich=0.25*sin(phase)+0.30*sin(2*phase)+0.25*sin(3*phase)+0.20*sin(4*phase)
      samples[i]=Float(((1-harmonics)*normal+harmonics*rich)*envelope*gain)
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
      voice.scheduleBuffer(buffer,at:nil,options:sustain ? [.loops] : [],completionHandler:nil)
      voice.play()
      voices[note]=voice
      voiceOrder.append(note)
      if !sustain {DispatchQueue.global().asyncAfter(deadline:.now()+c["strikeDuration"]!+0.1){[weak self,weak voice] in
        guard let self=self,let voice=voice else{return}
        self.lock.lock();defer{self.lock.unlock()}
        if self.voices[note] === voice {self.noteOffLocked(note)}
      }}
    } catch {
      keyboardEngine.detach(voice)
      throw error
    }
  }
  private func releaseNoteLocked(_ note:Int,_ volume:Double) {
    guard let voice=voices[note] else{return}
    let initial=max(0,min(1,volume))
    let start=ProcessInfo.processInfo.systemUptime
    scheduleNoteFade(note,voice,initial,start,calibration["releaseDuration"]!,calibration["releaseDecay"]!)
  }
  private func scheduleNoteFade(_ note:Int,_ voice:AVAudioPlayerNode,_ initial:Double,_ start:Double,_ duration:Double,_ decay:Double) {
    DispatchQueue.global().asyncAfter(deadline:.now()+0.02){[weak self,weak voice] in
      guard let self=self,let voice=voice else{return}
      self.lock.lock();defer{self.lock.unlock()}
      guard self.voices[note] === voice else{return}
      let t=max(0,min(1,(ProcessInfo.processInfo.systemUptime-start)/duration))
      if t>=1 {self.noteOffLocked(note);return}
      voice.volume=Float(initial*exp(-decay*t)*(1-t))
      self.scheduleNoteFade(note,voice,initial,start,duration,decay)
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
  private func startTunerLocked() throws {
    stopTunerLocked()
    let session=AVAudioSession.sharedInstance()
    guard session.recordPermission == .granted else {throw NSError(domain:"AriaScoreAudio",code:7,userInfo:[NSLocalizedDescriptionKey:"Microphone permission is required."])}
    try session.setCategory(.playAndRecord,mode:.measurement,options:[.mixWithOthers,.defaultToSpeaker])
    try session.setActive(true)
    let input=tunerEngine.inputNode
    let format=input.outputFormat(forBus:0)
    guard format.sampleRate>0,format.channelCount>0 else {throw NSError(domain:"AriaScoreAudio",code:8,userInfo:[NSLocalizedDescriptionKey:"Microphone unavailable."])}
    tunerLock.lock();tunerActive=true;tunerSamples=[];tunerReading=0;tunerLock.unlock()
    input.installTap(onBus:0,bufferSize:2048,format:format){[weak self] buffer,_ in
      guard let self=self,let channel=buffer.floatChannelData?[0] else{return}
      // Preserve full-rate microphone samples for high musical pitches.
      let analysisRate=format.sampleRate
      let capacity=max(8192,Int(analysisRate*0.17))
      self.tunerLock.lock()
      guard self.tunerActive else {self.tunerLock.unlock();return}
      for i in 0..<Int(buffer.frameLength){self.tunerSamples.append(Double(channel[i]))}
      if self.tunerSamples.count>capacity {self.tunerSamples.removeFirst(self.tunerSamples.count-capacity)}
      let samples=self.tunerSamples
      self.tunerLock.unlock()
      if samples.count>=2048 {
        let reading=self.estimatePitch(samples,analysisRate)
        self.tunerLock.lock()
        if self.tunerActive {self.tunerReading=reading}
        self.tunerLock.unlock()
      }
    }
    tunerTapInstalled=true
    do {try tunerEngine.start()} catch {stopTunerLocked();throw error}
  }
  private func stopTunerLocked() {
    tunerLock.lock();tunerActive=false;tunerReading=0;tunerLevelDb = -100;tunerSamples=[];tunerLock.unlock()
    if tunerTapInstalled {tunerEngine.inputNode.removeTap(onBus:0);tunerTapInstalled=false}
    if tunerEngine.isRunning {tunerEngine.stop()}
    tunerEngine.reset()
  }
  private func estimatePitch(_ x:[Double],_ sampleRate:Double)->Double {
    let mean=x.reduce(0,+)/Double(x.count)
    let energy=x.reduce(0){$0+($1-mean)*($1-mean)}/Double(x.count)
    tunerLock.lock()
    tunerLevelDb=10*log10(max(energy,1e-10))
    let sensitivity=tunerSensitivity
    let c=calibration
    tunerLock.unlock()
    let gate=c[sensitivity==0 ? "gateLow" : sensitivity==1 ? "gateNormal" : "gateHigh"]!
    let threshold=c[sensitivity==0 ? "yinLow" : sensitivity==1 ? "yinNormal" : "yinHigh"]!
    if energy<gate{return 0}
    let upper=yin(Array(x.suffix(min(2048,x.count))),sampleRate,180,c["maxHz"]!,threshold)
    var low=[Double]();low.reserveCapacity(x.count/8)
    for i in 0..<(x.count/8) {
      var sum=0.0
      for j in 0..<8 {sum+=x[i*8+j]}
      low.append(sum/8)
    }
    let lower=yin(low,sampleRate/8,c["minHz"]!,600,threshold)
    // Compare both periods against the same full-rate input.
    let highError=periodError(x,sampleRate,upper)
    let lowError=periodError(x,sampleRate,lower)
    let limit=threshold*c["confidenceMultiplier"]!
    if highError>limit && lowError>limit{return 0}
    if highError>limit{return lower}
    if lowError>limit{return upper}
    return lowError+c["candidateMargin"]!<highError ? lower:upper
  }
  private func periodError(_ x:[Double],_ rate:Double,_ hz:Double)->Double {
    guard hz>0,hz.isFinite else{return .infinity}
    let lag=rate/hz
    let whole=Int(floor(lag))
    let fraction=lag-Double(whole)
    let start=max(whole+1,x.count-2048)
    guard start<x.count else{return .infinity}
    let mean=x.reduce(0,+)/Double(x.count)
    var error=0.0,power=0.0
    for i in start..<x.count {
      let a=x[i]-mean
      let b=x[i-whole]*(1-fraction)+x[i-whole-1]*fraction-mean
      error+=(a-b)*(a-b)
      power+=a*a+b*b
    }
    return power>1e-20 ? error/power:.infinity
  }
  private func yin(_ x:[Double],_ sampleRate:Double,_ minHz:Double,_ maxHz:Double,_ threshold:Double)->Double {
    let maxLag=min(x.count/2-1,Int(sampleRate/minHz)+2)
    let minLag=max(2,Int(sampleRate/maxHz))
    guard maxLag>minLag+1 else{return 0}
    var d=[Double](repeating:0,count:maxLag+1)
    var cumulative=0.0
    let window=x.count-maxLag
    for lag in 1...maxLag {
      var sum=0.0
      for i in 0..<window {let diff=x[i]-x[i+lag];sum+=diff*diff}
      cumulative+=sum
      d[lag]=cumulative>1e-20 ? sum*Double(lag)/cumulative:1
    }
    var lag=minLag
    while lag<maxLag {
      if d[lag]<threshold {
        while lag<maxLag && d[lag+1]<d[lag] {lag+=1}
        if lag>=maxLag{return 0}
        let a=d[lag-1],b=d[lag],c=d[lag+1]
        let denominator=a-2*b+c
        let correction=abs(denominator)>1e-10 ? max(-0.5,min(0.5,0.5*(a-c)/denominator)):0
        let hz=sampleRate/(Double(lag)+correction)
        return hz>=minHz && hz<=maxHz ? hz:0
      }
      lag+=1
    }
    return 0
  }
  private func localURL(_ uri:String)throws->URL {
    guard let url=URL(string:uri),url.isFileURL else {throw NSError(domain:"AriaScoreAudio",code:9,userInfo:[NSLocalizedDescriptionKey:"Invalid local audio file."])}
    return url
  }
  private func loadMediaLocked(_ uri:String)throws {
    media?.stop();media=nil
    let session=AVAudioSession.sharedInstance()
    try session.setCategory(.playback,mode:.default,options:[.mixWithOthers])
    try session.setActive(true)
    let player=try AVAudioPlayer(contentsOf:localURL(uri))
    player.enableRate=true
    guard player.prepareToPlay() else {throw NSError(domain:"AriaScoreAudio",code:10,userInfo:[NSLocalizedDescriptionKey:"Cannot prepare audio."])}
    media=player
  }
  private func startRecordingLocked(_ uri:String)throws {
    guard rehearsal==nil else {throw NSError(domain:"AriaScoreAudio",code:11,userInfo:[NSLocalizedDescriptionKey:"Already recording."])}
    let session=AVAudioSession.sharedInstance()
    guard session.recordPermission == .granted else {throw NSError(domain:"AriaScoreAudio",code:7,userInfo:[NSLocalizedDescriptionKey:"Microphone permission required."])}
    stopTunerLocked();stopLocked();stopToneLocked();allNotesOffLocked();media?.stop();media=nil
    try session.setCategory(.playAndRecord,mode:.default,options:[.defaultToSpeaker])
    try session.setActive(true)
    let url=try localURL(uri)
    let rec=try AVAudioRecorder(url:url,settings:[AVFormatIDKey:kAudioFormatMPEG4AAC,AVSampleRateKey:44100,AVNumberOfChannelsKey:1,AVEncoderBitRateKey:128000])
    guard rec.prepareToRecord(),rec.record() else {try? FileManager.default.removeItem(at:url);throw NSError(domain:"AriaScoreAudio",code:12,userInfo:[NSLocalizedDescriptionKey:"Cannot start recording."])}
    rehearsal=rec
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
