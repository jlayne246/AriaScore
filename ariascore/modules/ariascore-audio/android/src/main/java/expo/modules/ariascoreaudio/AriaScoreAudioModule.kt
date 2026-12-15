package expo.modules.ariascoreaudio

import android.media.AudioAttributes
import android.media.AudioManager
import android.media.AudioFocusRequest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.MediaPlayer
import android.net.Uri
import java.io.File
import android.Manifest
import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.*

class AriaScoreAudioModule : Module() {
    private val guard = Any()
    private var epoch=0
    private var focusRequest:AudioFocusRequest?=null
    private var audioManager:AudioManager?=null
    private var receiverRegistered=false
    private val focusListener=AudioManager.OnAudioFocusChangeListener { change ->
        if(change==AudioManager.AUDIOFOCUS_LOSS || change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) synchronized(guard){interruptLocked()}
    }
    private val noisyReceiver=object:BroadcastReceiver(){override fun onReceive(context:Context?,intent:Intent?){if(intent?.action==AudioManager.ACTION_AUDIO_BECOMING_NOISY)synchronized(guard){interruptLocked()}}}
    private var track: AudioTrack? = null
    private var toneTrack: AudioTrack? = null
    private val rate = 48000
    private val voices = LinkedHashMap<Int, AudioTrack>()
    @Volatile private var recorder: AudioRecord? = null
    private var media: MediaPlayer? = null
    private var rehearsal: MediaRecorder? = null
    private var rehearsalPath: String? = null
    private var captureThread: Thread? = null
    @Volatile private var capturing = false
    @Volatile private var detectedFrequency = 0.0
    @Volatile private var tunerLevelDb = -100.0
    @Volatile private var tunerSensitivity = 1
    private val calibrationDefaults=mapOf("voiceGain" to 0.1,"bassBoost" to 1.6,"bassHarmonics" to 0.65,"bassCorner" to 180.0,"attack" to 0.008,"strikeDuration" to 0.8,"strikeDecay" to 4.0,"releaseDuration" to 2.2,"releaseDecay" to 4.5,"polyphony" to 8.0,"gateLow" to 0.000005,"gateNormal" to 1.6e-7,"gateHigh" to 2.5e-8,"yinLow" to 0.15,"yinNormal" to 0.22,"yinHigh" to 0.28,"minHz" to 16.0,"maxHz" to 8000.0,"candidateMargin" to 0.035,"confidenceMultiplier" to 1.5)
    private val calibrationBounds=mapOf("voiceGain" to (0.03 to 0.12),"bassBoost" to (1.0 to 2.0),"bassHarmonics" to (0.0 to 0.85),"bassCorner" to (80.0 to 300.0),"attack" to (0.003 to 0.05),"strikeDuration" to (0.2 to 3.0),"strikeDecay" to (0.5 to 12.0),"releaseDuration" to (0.1 to 8.0),"releaseDecay" to (0.5 to 12.0),"polyphony" to (1.0 to 8.0),"gateLow" to (1e-9 to 0.001),"gateNormal" to (1e-9 to 0.001),"gateHigh" to (1e-9 to 0.001),"yinLow" to (0.05 to 0.4),"yinNormal" to (0.05 to 0.4),"yinHigh" to (0.05 to 0.4),"minHz" to (16.0 to 100.0),"maxHz" to (1000.0 to 8000.0),"candidateMargin" to (0.0 to 0.2),"confidenceMultiplier" to (1.0 to 2.0))
    @Volatile private var calibration=calibrationDefaults
    private fun calibrate(values:Map<String,Double>) {
        calibration=calibrationDefaults.mapValues { (key,default) ->
            val range=calibrationBounds.getValue(key)
            val value=values[key] ?: default
            if(value.isFinite())value.coerceIn(range.first,range.second) else default
        }
    }

    override fun definition() = ModuleDefinition {
        Name("AriaScoreAudio")
        AsyncFunction("configureAudio") { values:Map<String,Double> -> synchronized(guard){calibrate(values)} }
        AsyncFunction("audioEpoch") { synchronized(guard){epoch} }
        OnCreate {
            val context=appContext.reactContext
            if(context!=null){
                audioManager=context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
                val filter=IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
                if(Build.VERSION.SDK_INT>=33)context.registerReceiver(noisyReceiver,filter,Context.RECEIVER_NOT_EXPORTED) else context.registerReceiver(noisyReceiver,filter)
                receiverRegistered=true
            }
        }
        AsyncFunction("startMetronome") { bpm: Int, beats: Int, subdivision: Int, accent: Boolean, volume: Double ->
            startPattern(bpm, beats, subdivision, if (accent) 1 else 0, volume)
        }
        AsyncFunction("startMetronomePattern") { bpm: Int, beats: Int, subdivision: Int, accentMask: Int, volume: Double ->
            startPattern(bpm, beats, subdivision, accentMask, volume)
        }
        AsyncFunction("stopMetronome") { synchronized(guard) { stopLocked() } }
        AsyncFunction("setMetronomeVolume") { volume: Double ->
            synchronized(guard) { track?.setVolume(volume.coerceIn(0.0, 1.0).toFloat()); Unit }
        }
        AsyncFunction("metronomeFrame") {
            synchronized(guard) { track?.playbackHeadPosition?.toLong()?.and(0xffffffffL)?.toDouble() ?: -1.0 }
        }
        AsyncFunction("playTone") { frequency: Double, duration: Double, volume: Double, piano: Boolean ->
            synchronized(guard) { playToneLocked(frequency, duration, volume, piano) }
        }
        AsyncFunction("stopTone") { synchronized(guard) { stopToneLocked() } }
        AsyncFunction("noteOn") { note: Int, frequency: Double, volume: Double -> synchronized(guard) { noteOnLocked(note, frequency, volume) } }
        AsyncFunction("strikeNote") { note: Int, frequency: Double, volume: Double -> synchronized(guard) { noteOnLocked(note,frequency,volume,false) } }
        AsyncFunction("noteOff") { note: Int -> synchronized(guard) { noteOffLocked(note) } }
        AsyncFunction("releaseNote") { note:Int, volume:Double -> synchronized(guard) { releaseNoteLocked(note,volume) } }
        AsyncFunction("allNotesOff") { synchronized(guard) { allNotesOffLocked() } }
        AsyncFunction("startTuner") { synchronized(guard) { startTunerLocked() } }
        AsyncFunction("stopTuner") { synchronized(guard) { stopTunerLocked() } }
        AsyncFunction("tunerFrequency") { detectedFrequency }
        AsyncFunction("tunerLevel") { tunerLevelDb }
        AsyncFunction("setTunerSensitivity") { level:Int -> tunerSensitivity=level.coerceIn(0,2);Unit }
        AsyncFunction("loadMedia") { uri: String -> synchronized(guard) { loadMediaLocked(uri) } }
        AsyncFunction("playMedia") { synchronized(guard) { media?.let{requestFocusLocked();it.start()}; Unit } }
        AsyncFunction("pauseMedia") { synchronized(guard) { if(media?.isPlaying==true)media?.pause();releaseFocusIfIdleLocked(); Unit } }
        AsyncFunction("seekMedia") { seconds: Double -> synchronized(guard) { media?.let { it.seekTo((seconds.coerceIn(0.0,it.duration/1000.0)*1000).toInt()) }; Unit } }
        AsyncFunction("mediaSpeed") { speed: Double -> synchronized(guard) { require(speed in 0.5..2.0);media?.let { val playing=it.isPlaying;it.playbackParams=it.playbackParams.setSpeed(speed.toFloat()).setPitch(1f);if(!playing)it.pause() }; Unit } }
        AsyncFunction("mediaStatus") { synchronized(guard) { val m=media;mapOf("position" to (m?.currentPosition ?: 0)/1000.0,"duration" to (m?.duration ?: 0)/1000.0,"playing" to (m?.isPlaying ?: false)) } }
        AsyncFunction("closeMedia") { synchronized(guard) { closeMediaLocked() } }
        AsyncFunction("startRecording") { uri: String -> synchronized(guard) { startRecordingLocked(uri) } }
        AsyncFunction("stopRecording") { synchronized(guard) { stopRecordingLocked() } }
        OnDestroy { synchronized(guard) { interruptLocked();if(receiverRegistered){try{appContext.reactContext?.unregisterReceiver(noisyReceiver)}catch(_:Exception){};receiverRegistered=false} } }
        OnActivityEntersBackground { synchronized(guard) { interruptLocked() } }
    }

    private fun requestFocusLocked(){
        if(focusRequest!=null)return
        val manager=audioManager ?: (appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager) ?: error("Audio manager unavailable.")
        audioManager=manager
        val request=AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener(focusListener)
            .setWillPauseWhenDucked(true).build()
        check(manager.requestAudioFocus(request)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED){"Audio focus unavailable."}
        focusRequest=request
    }
    private fun releaseFocusIfIdleLocked(){
        if(track!=null||toneTrack!=null||voices.isNotEmpty()||media?.isPlaying==true||rehearsal!=null||recorder!=null)return
        focusRequest?.let{audioManager?.abandonAudioFocusRequest(it)}
        focusRequest=null
    }
    private fun interruptLocked(){
        epoch++
        stopLocked();stopToneLocked();allNotesOffLocked();stopTunerLocked();closeMediaLocked()
        try{stopRecordingLocked()}catch(_:Exception){}
        releaseFocusIfIdleLocked()
    }
    private fun startPattern(bpm: Int, beats: Int, subdivision: Int, accentMask: Int, volume: Double) {
            synchronized(guard) {
                require(bpm in 20..300 && beats in 1..12 && subdivision in 1..4 && volume in 0.0..1.0)
                require(accentMask in 0 until (1 shl beats))
                stopLocked()
                requestFocusLocked()
                // A whole bar loops in native audio; no JS callback drives the clicks.
                val length = (rate * 60.0 * beats / bpm).roundToInt()
                val samples = ShortArray(length)
                for (step in 0 until beats * subdivision) {
                    val start = (step.toDouble() * length / (beats * subdivision)).roundToInt()
                    val downbeat = step % subdivision == 0 && (accentMask and (1 shl (step / subdivision))) != 0
                    val main = step % subdivision == 0
                    val frequency = if (downbeat) 1800.0 else if (main) 1200.0 else 800.0
                    val gain = if (downbeat) 0.8 else if (main) 0.55 else 0.28
                    val count = minOf(rate * 25 / 1000, length - start)
                    for (i in 0 until count) {
                        val t = i.toDouble() / rate
                        val envelope = minOf(1.0, i / 48.0) * exp(-t * 180.0)
                        samples[start + i] = (sin(2 * PI * frequency * t) * envelope * gain * Short.MAX_VALUE).roundToInt().toShort()
                    }
                }
                val player = AudioTrack.Builder()
                    .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                    .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(samples.size * 2)
                    .build()
                try {
                    check(player.state == AudioTrack.STATE_INITIALIZED || player.state == AudioTrack.STATE_NO_STATIC_DATA)
                    check(player.write(samples, 0, samples.size) == samples.size)
                    check(player.setLoopPoints(0, length, -1) == AudioTrack.SUCCESS)
                    player.setVolume(volume.toFloat())
                    player.play()
                    track = player
                } catch (e: Exception) {
                    player.release()
                    throw e
                }
            }
        }
    private fun playToneLocked(frequency: Double, duration: Double, volume: Double, piano: Boolean) {
        require(frequency in 16.0..5000.0 && duration in 0.05..30.0 && volume in 0.0..1.0)
        stopToneLocked()
        requestFocusLocked()
        val length = (rate * duration).roundToInt()
        val samples = ShortArray(length)
        for (i in samples.indices) {
            val t = i.toDouble() / rate
            val edge = minOf(1.0, t / 0.008, (length - 1 - i).toDouble() / rate / 0.035)
            val phase = 2 * PI * frequency * t
            val signal = if (piano) (0.72 * sin(phase) + 0.20 * sin(2 * phase) + 0.08 * sin(3 * phase)) * exp(-3.0 * t) else sin(phase)
            samples[i] = (signal * edge * 0.45 * Short.MAX_VALUE).roundToInt().toShort()
        }
        val player = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size * 2).build()
        try {
            check(player.state == AudioTrack.STATE_INITIALIZED || player.state == AudioTrack.STATE_NO_STATIC_DATA)
            check(player.write(samples, 0, samples.size) == samples.size)
            player.setVolume(volume.toFloat())
            player.play()
            toneTrack = player
        } catch (e: Exception) { player.release(); throw e }
    }

    private fun noteOnLocked(note: Int, frequency: Double, volume: Double, sustain:Boolean=true) {
        require(note in 0..127 && frequency in 16.0..5000.0 && volume in 0.0..1.0)
        noteOffLocked(note)
        val c=calibration
        while (voices.size >= c.getValue("polyphony").toInt()) noteOffLocked(voices.keys.first())
        val bass=(1-frequency/c.getValue("bassCorner")).coerceIn(0.0,1.0)
        val boost=1+(c.getValue("bassBoost")-1)*bass
        val harmonics=c.getValue("bassHarmonics")*bass
        val gain=min(0.12,c.getValue("voiceGain")*boost)
        requestFocusLocked()
        // An integer number of cycles keeps the sustain loop phase-continuous.
        val cycles = max(1, (frequency * 0.12).roundToInt())
        val length = if(sustain) (rate * cycles / frequency).roundToInt() else (rate*c.getValue("strikeDuration")).roundToInt()
        val samples = ShortArray(length)
        for (i in samples.indices) {
            val t=i.toDouble()/rate
            val phase = if(sustain) 2 * PI * cycles * i / length else 2*PI*frequency*t
            val envelope=if(sustain) 1.0 else minOf(1.0,t/c.getValue("attack"),(length-i).toDouble()/rate/0.045)*exp(-c.getValue("strikeDecay")*t)
            samples[i] = (((1-harmonics)*(0.72*sin(phase)+0.20*sin(2*phase)+0.08*sin(3*phase))+harmonics*(0.25*sin(phase)+0.30*sin(2*phase)+0.25*sin(3*phase)+0.20*sin(4*phase)))*envelope*gain*Short.MAX_VALUE).roundToInt().toShort()
        }
        val voice = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(length*2).build()
        try {
            check(voice.write(samples,0,length)==length)
            if(sustain)check(voice.setLoopPoints(0,length,-1)==AudioTrack.SUCCESS)
            voice.setVolume(volume.toFloat())
            voice.play()
            voices[note]=voice
            if(!sustain) android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({synchronized(guard){if(voices[note]===voice)noteOffLocked(note)}},(c.getValue("strikeDuration")*1000+100).toLong())
        } catch (e: Exception) { voice.release(); throw e }
    }
    // Fade on the native clock; identity checks prevent an old release
    // from changing the volume of a retriggered or stolen voice.
    private fun releaseNoteLocked(note:Int,volume:Double) {
        val voice=voices[note] ?: return
        val initial=volume.coerceIn(0.0,1.0)
        val handler=android.os.Handler(android.os.Looper.getMainLooper())
        val start=android.os.SystemClock.uptimeMillis()
        val c=calibration
        val duration=c.getValue("releaseDuration")*1000
        val decay=c.getValue("releaseDecay")
        val fade=object:Runnable {
            override fun run() {
                synchronized(guard) {
                    if(voices[note]!==voice)return
                    val t=((android.os.SystemClock.uptimeMillis()-start)/duration).coerceIn(0.0,1.0)
                    if(t>=1.0){noteOffLocked(note);return}
                    val gain=exp(-decay*t)*(1.0-t)
                    voice.setVolume((initial*gain).toFloat())
                    handler.postDelayed(this,20)
                }
            }
        }
        handler.post(fade)
    }
    private fun noteOffLocked(note: Int) {
        val voice=voices.remove(note) ?: return
        try { voice.stop() } catch (_: IllegalStateException) {}
        voice.release()
        releaseFocusIfIdleLocked()
    }
    private fun allNotesOffLocked() { voices.keys.toList().forEach { noteOffLocked(it) } }

    @android.annotation.SuppressLint("MissingPermission")
    private fun startTunerLocked() {
        stopTunerLocked()
        val context = appContext.reactContext ?: error("No application context.")
        check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) { "Microphone permission is required." }
        val inputRate=48000
        val size=8192
        val minimum=AudioRecord.getMinBufferSize(inputRate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT)
        check(minimum>0) {"Microphone format unavailable."}
        val input=AudioRecord(MediaRecorder.AudioSource.MIC,inputRate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,max(minimum,size*4))
        try {
            check(input.state==AudioRecord.STATE_INITIALIZED)
            input.startRecording()
            check(input.recordingState==AudioRecord.RECORDSTATE_RECORDING)
            recorder=input;capturing=true;detectedFrequency=0.0
            captureThread=Thread {
                val samples=ShortArray(size)
                val block=ShortArray(2048)
                var filled=0
                while(capturing && recorder===input) {
                    val n=try {input.read(block,0,block.size)} catch (_:Exception){-1}
                    if(n<=0)break
                    if(n>=size){System.arraycopy(block,n-size,samples,0,size);filled=size}
                    else {
                        System.arraycopy(samples,n,samples,0,size-n)
                        System.arraycopy(block,0,samples,size-n,n)
                        filled=min(size,filled+n)
                    }
                    if(filled>=2048) {
                        val data=DoubleArray(filled){samples[size-filled+it]/32768.0}
                        detectedFrequency=estimatePitch(data,inputRate.toDouble())
                    }
                }
                detectedFrequency=0.0
            }.apply {name="AriaScoreTuner";start()}
        } catch(e:Exception) { capturing=false;recorder=null;input.release();throw e }
    }
    private fun stopTunerLocked() {
        capturing=false
        val input=recorder;recorder=null
        try {input?.stop()} catch (_:Exception){}
        try {captureThread?.join(300)} catch (_:InterruptedException){}
        captureThread=null;input?.release();detectedFrequency=0.0;tunerLevelDb=-100.0
    }
    // YIN cumulative mean normalized difference, with parabolic refinement.
    private fun estimatePitch(x:DoubleArray, sampleRate:Double):Double {
        val mean=x.average()
        val energy=x.sumOf{(it-mean)*(it-mean)}/x.size
        tunerLevelDb=10*log10(max(energy,1e-10))
        val sensitivity=tunerSensitivity
        val c=calibration
        val gate=c.getValue(when(sensitivity){0->"gateLow";1->"gateNormal";else->"gateHigh"})
        val threshold=c.getValue(when(sensitivity){0->"yinLow";1->"yinNormal";else->"yinHigh"})
        if(energy<gate)return 0.0
        // Full-rate short window for upper notes, decimated long window for bass.
        // Try the short estimator only when several periods fit inside its window.
        val fast=x.takeLast(min(2048,x.size)).toDoubleArray()
        val upper=yin(fast,sampleRate,180.0,c.getValue("maxHz"),threshold)
        // A full-window bass candidate prevents a strong harmonic from winning
        // simply because the fundamental is too slow for the short estimator.
        val low=DoubleArray(x.size/8){i->var sum=0.0;for(j in 0..7)sum+=x[i*8+j];sum/8}
        val lower=yin(low,sampleRate/8,c.getValue("minHz"),600.0,threshold)
        // Compare candidates against the same undecimated samples. A longer
        // period is not evidence of a lower fundamental unless it fits better.
        val highError=periodError(x,sampleRate,upper)
        val lowError=periodError(x,sampleRate,lower)
        val limit=threshold*c.getValue("confidenceMultiplier")
        if(highError>limit && lowError>limit)return 0.0
        if(highError>limit)return lower
        if(lowError>limit)return upper
        return if(lowError+c.getValue("candidateMargin")<highError)lower else upper
    }
    private fun periodError(x:DoubleArray,rate:Double,hz:Double):Double {
        if(hz<=0 || !hz.isFinite())return Double.POSITIVE_INFINITY
        val lag=rate/hz
        val whole=floor(lag).toInt()
        val fraction=lag-whole
        val start=max(whole+1,x.size-2048)
        if(start>=x.size)return Double.POSITIVE_INFINITY
        var error=0.0
        var power=0.0
        val mean=x.average()
        for(i in start until x.size){
            val a=x[i]-mean
            val b=x[i-whole]*(1-fraction)+x[i-whole-1]*fraction-mean
            error+=(a-b)*(a-b)
            power+=a*a+b*b
        }
        return if(power>1e-20)error/power else Double.POSITIVE_INFINITY
    }
    private fun yin(x:DoubleArray,sampleRate:Double,minHz:Double,maxHz:Double,threshold:Double):Double {
        val maxLag=min(x.size/2-1,(sampleRate/minHz).toInt()+2)
        val minLag=max(2,(sampleRate/maxHz).toInt())
        if(maxLag<=minLag+1)return 0.0
        val d=DoubleArray(maxLag+1)
        var cumulative=0.0
        val window=x.size-maxLag
        for(lag in 1..maxLag){
            var sum=0.0
            for(i in 0 until window){val diff=x[i]-x[i+lag];sum+=diff*diff}
            cumulative+=sum
            d[lag]=if(cumulative>1e-20)sum*lag/cumulative else 1.0
        }
        var lag=minLag
        while(lag<maxLag){
            if(d[lag]<threshold){
                while(lag<maxLag&&d[lag+1]<d[lag])lag++
                if(lag>=maxLag)return 0.0
                val a=d[lag-1];val b=d[lag];val c=d[lag+1]
                val denominator=a-2*b+c
                val correction=if(abs(denominator)>1e-10)(0.5*(a-c)/denominator).coerceIn(-0.5,0.5) else 0.0
                val hz=sampleRate/(lag+correction)
                return if(hz in minHz..maxHz)hz else 0.0
            }
            lag++
        }
        return 0.0
    }
        private fun closeMediaLocked() { media?.release();media=null;releaseFocusIfIdleLocked() }
    private fun loadMediaLocked(uri:String) {
        closeMediaLocked()
        val context=appContext.reactContext ?: error("No application context.")
        val player=MediaPlayer()
        try {
            player.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            player.setDataSource(context,Uri.parse(uri))
            player.prepare()
            media=player
            player.setOnCompletionListener{synchronized(guard){releaseFocusIfIdleLocked()}}
        } catch(e:Exception){player.release();throw e}
    }
    @android.annotation.SuppressLint("MissingPermission")
    @Suppress("DEPRECATION")
    private fun startRecordingLocked(uri:String) {
        check(rehearsal==null) {"Already recording."}
        val context=appContext.reactContext ?: error("No application context.")
        check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED) {"Microphone permission required."}
        stopTunerLocked();stopLocked();stopToneLocked();allNotesOffLocked();closeMediaLocked()
        val path=Uri.parse(uri).path ?: error("Invalid recording path.")
        val rec=MediaRecorder()
        try {
            rec.setAudioSource(MediaRecorder.AudioSource.MIC)
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            rec.setAudioSamplingRate(44100)
            rec.setAudioEncodingBitRate(128000)
            rec.setOutputFile(path)
            rec.prepare();rec.start()
            rehearsal=rec;rehearsalPath=path
        } catch(e:Exception){rec.release();File(path).delete();throw e}
    }
    private fun stopRecordingLocked() {
        val rec=rehearsal ?: return
        val path=rehearsalPath
        rehearsal=null;rehearsalPath=null
        try {rec.stop()} catch(e:Exception){path?.let{File(it).delete()};throw e}
        finally {rec.release()}
    }
    private fun stopToneLocked() {
        val old = toneTrack ?: return
        toneTrack = null
        try { old.stop() } catch (_: IllegalStateException) {}
        old.release()
        releaseFocusIfIdleLocked()
    }

    private fun stopLocked() {
        val old = track ?: return
        track = null
        try { old.stop() } catch (_: IllegalStateException) {}
        old.release()
        releaseFocusIfIdleLocked()
    }
}
