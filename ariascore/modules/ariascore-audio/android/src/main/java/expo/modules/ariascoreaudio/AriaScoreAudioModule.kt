package expo.modules.ariascoreaudio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.*

class AriaScoreAudioModule : Module() {
    private val guard = Any()
    private var track: AudioTrack? = null
    private var toneTrack: AudioTrack? = null
    private val rate = 48000
    private val voices = LinkedHashMap<Int, AudioTrack>()

    override fun definition() = ModuleDefinition {
        Name("AriaScoreAudio")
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
        AsyncFunction("noteOff") { note: Int -> synchronized(guard) { noteOffLocked(note) } }
        AsyncFunction("allNotesOff") { synchronized(guard) { allNotesOffLocked() } }
        OnDestroy { synchronized(guard) { stopLocked(); stopToneLocked(); allNotesOffLocked() } }
        OnActivityEntersBackground { synchronized(guard) { stopLocked(); stopToneLocked(); allNotesOffLocked() } }
    }

    private fun startPattern(bpm: Int, beats: Int, subdivision: Int, accentMask: Int, volume: Double) {
            synchronized(guard) {
                require(bpm in 20..300 && beats in 1..12 && subdivision in 1..4 && volume in 0.0..1.0)
                require(accentMask in 0 until (1 shl beats))
                stopLocked()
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

    private fun noteOnLocked(note: Int, frequency: Double, volume: Double) {
        require(note in 0..127 && frequency in 16.0..5000.0 && volume in 0.0..1.0)
        noteOffLocked(note)
        if (voices.size >= 8) noteOffLocked(voices.keys.first())
        // An integer number of cycles keeps the sustain loop phase-continuous.
        val cycles = max(1, (frequency * 0.12).roundToInt())
        val length = (rate * cycles / frequency).roundToInt()
        val samples = ShortArray(length)
        for (i in samples.indices) {
            val phase = 2 * PI * cycles * i / length
            samples[i] = ((0.72*sin(phase)+0.20*sin(2*phase)+0.08*sin(3*phase))*0.09*Short.MAX_VALUE).roundToInt().toShort()
        }
        val voice = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(length*2).build()
        try {
            check(voice.write(samples,0,length)==length)
            check(voice.setLoopPoints(0,length,-1)==AudioTrack.SUCCESS)
            voice.setVolume(volume.toFloat())
            voice.play()
            voices[note]=voice
        } catch (e: Exception) { voice.release(); throw e }
    }
    private fun noteOffLocked(note: Int) {
        val voice=voices.remove(note) ?: return
        try { voice.stop() } catch (_: IllegalStateException) {}
        voice.release()
    }
    private fun allNotesOffLocked() { voices.keys.toList().forEach { noteOffLocked(it) } }

    private fun stopToneLocked() {
        val old = toneTrack ?: return
        toneTrack = null
        try { old.stop() } catch (_: IllegalStateException) {}
        old.release()
    }

    private fun stopLocked() {
        val old = track ?: return
        track = null
        try { old.stop() } catch (_: IllegalStateException) {}
        old.release()
    }
}
