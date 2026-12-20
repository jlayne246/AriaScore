package expo.modules.ariascorepdfrenderer

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import org.json.JSONObject

class RenderPageOptions : Record {
    @Field lateinit var pdfPath: String
    @Field var page: Int = 1
    @Field var width: Int = 0
    @Field var height: Int = 0
}

class AriaScorePdfRendererModule : Module() {
    // Android PdfRenderer supports only one open page per renderer. Serialize
    // access and keep a small LRU of open documents, not open page/bitmap objects.
    private val lock = Any()
    private val sessions = LinkedHashMap<String, PdfRenderer>(4, 0.75f, true)
    private val maxSessions = 2

    override fun definition() = ModuleDefinition {
        Name("AriaScorePdfRenderer")
        AsyncFunction("getPageCount") { pdfPath: String ->
            synchronized(lock) {
                val file = resolveFile(pdfPath)
                rendererFor(file, identity(file)).pageCount
            }
        }
        AsyncFunction("renderPage") { options: RenderPageOptions ->
            synchronized(lock) {
                renderPage(options.pdfPath, options.page, options.width, options.height)
            }
        }
        AsyncFunction("clearCache") {
            synchronized(lock) {
                closeSessions()
                val dir = File(cacheRoot())
                if (dir.exists() && !dir.deleteRecursively()) error("Could not clear PDF cache.")
                true
            }
        }
        AsyncFunction("clearDocumentCache") { pdfPath: String ->
            synchronized(lock) {
                val file = resolveFile(pdfPath)
                closeSessions()
                val dir = File(cacheRoot(), pathKey(file))
                if (dir.exists() && !dir.deleteRecursively()) error("Could not clear document cache.")
                true
            }
        }
        OnDestroy {
            synchronized(lock) { closeSessions() }
        }
    }

    private fun closeSessions() {
        sessions.values.forEach { runCatching { it.close() } }
        sessions.clear()
    }

    private fun digest(value: String): String =
        MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it.toInt() and 0xff) }

    private fun identity(file: File): String =
        digest(file.canonicalPath + ":" + file.length() + ":" + file.lastModified())

    private fun pathKey(file: File): String = file.absolutePath.hashCode().toString()

    private fun rendererFor(file: File, key: String): PdfRenderer {
        sessions[key]?.let { return it }
        val start = SystemClock.elapsedRealtime()
        val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
        val renderer = try { PdfRenderer(descriptor) } catch (error: Throwable) {
            descriptor.close()
            throw error
        }
        // PdfRenderer owns the descriptor after successful construction.
        sessions[key] = renderer
        while (sessions.size > maxSessions) {
            val oldest = sessions.entries.iterator()
            val entry = oldest.next()
            oldest.remove()
            entry.value.close()
        }
        Log.d("AriaScorePerf", "renderer init=" + (SystemClock.elapsedRealtime() - start) + "ms")
        return renderer
    }

    private fun cacheRoot(): String {
        val context = appContext.reactContext ?: error("React context unavailable.")
        return File(context.cacheDir, "ariascore-rendered-pages").absolutePath
    }

    private fun renderPage(pdfPath: String, pageNumber: Int, width: Int, height: Int): Map<String, Any> {
        require(width > 0 && height > 0 && pageNumber > 0) { "Invalid page or render dimensions." }
        val started = SystemClock.elapsedRealtime()
        val file = resolveFile(pdfPath)
        val key = identity(file)
        val dir = File(File(cacheRoot(), pathKey(file)), "v2-$key")
        if (!dir.exists() && !dir.mkdirs()) error("Could not create PDF cache directory.")
        // The requested dimensions identify the cache entry; sidecar stores the
        // actual aspect-fitted dimensions so hits need not open the document.
        val stem = "page_${pageNumber}_${width}x${height}"
        val output = File(dir, "$stem.png")
        val metadata = File(dir, "$stem.json")
        if (output.isFile && output.length() > 0 && metadata.isFile) {
            val cached = runCatching {
                val info = JSONObject(metadata.readText())
                val rw = info.getInt("width")
                val rh = info.getInt("height")
                val count = info.getInt("totalPages")
                val aspect = info.getDouble("aspectRatio")
                require(rw > 0 && rh > 0 && pageNumber <= count && aspect > 0 && info.getLong("bytes") == output.length())
                result(output, rw, rh, pageNumber, count, aspect)
            }.getOrNull()
            if (cached != null) {
                Log.d("AriaScorePerf", "page=$pageNumber CACHE_HIT TOTAL=" + (SystemClock.elapsedRealtime()-started) + "ms")
                return cached
            }
        }

        val renderer = rendererFor(file, key)
        require(pageNumber <= renderer.pageCount) { "Invalid page number: $pageNumber" }
        val count = renderer.pageCount
        val tmp = File(dir, "$stem.png.tmp")
        val tmpMeta = File(dir, "$stem.json.tmp")
        try {
            renderer.openPage(pageNumber - 1).use { page ->
                val ratio = page.width.toDouble() / page.height.toDouble()
                val requested = width.toDouble() / height.toDouble()
                val rw = if (requested > ratio) (height * ratio).toInt() else width
                val rh = if (requested > ratio) height else (width / ratio).toInt()
                require(rw > 0 && rh > 0) { "Invalid fitted page size." }
                val bitmap = Bitmap.createBitmap(rw, rh, Bitmap.Config.ARGB_8888)
                try {
                    bitmap.eraseColor(Color.WHITE)
                    val renderStart = SystemClock.elapsedRealtime()
                    page.render(bitmap, Rect(0, 0, rw, rh), null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
                    Log.d("AriaScorePerf", "page=$pageNumber render=" + (SystemClock.elapsedRealtime()-renderStart) + "ms")
                    val pngStart = SystemClock.elapsedRealtime()
                    FileOutputStream(tmp).use { stream ->
                        check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)) { "PNG encoding failed." }
                    }
                    Log.d("AriaScorePerf", "page=$pageNumber png=" + (SystemClock.elapsedRealtime()-pngStart) + "ms")
                } finally {
                    bitmap.recycle()
                }
                check(identity(file) == key) { "PDF changed during rendering." }
                tmpMeta.writeText(JSONObject().put("width", rw).put("height", rh)
                    .put("totalPages", count).put("aspectRatio", ratio).put("bytes", tmp.length()).toString())
                // Publish completed files only. Interrupted writes never qualify as hits.
                if (metadata.exists()) check(metadata.delete())
                if (output.exists()) check(output.delete())
                check(tmp.renameTo(output)) { "Could not publish rendered page." }
                check(tmpMeta.renameTo(metadata)) { "Could not publish page metadata." }
                Log.d("AriaScorePerf", "page=$pageNumber CACHE_MISS TOTAL=" + (SystemClock.elapsedRealtime()-started) + "ms")
                return result(output, rw, rh, pageNumber, count, ratio)
            }
        } finally {
            tmp.delete()
            tmpMeta.delete()
        }
    }

    private fun result(file: File, width: Int, height: Int, page: Int, count: Int, ratio: Double): Map<String, Any> =
        mapOf("uri" to Uri.fromFile(file).toString(), "width" to width, "height" to height,
            "page" to page, "totalPages" to count, "aspectRatio" to ratio)

    private fun resolveFile(path: String): File {
        val file = File(if (path.startsWith("file://")) Uri.parse(path).path ?: error("Invalid file URI.") else path)
        require(file.isFile) { "PDF file unavailable." }
        return file
    }
}
