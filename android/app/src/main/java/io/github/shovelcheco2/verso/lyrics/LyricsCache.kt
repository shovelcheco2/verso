package io.github.shovelcheco2.verso.lyrics

import android.content.Context
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/** Ausências expiram em 7 dias porque o acervo do LRCLIB continua crescendo. */
object LyricsCache {
    private const val MISS_TTL_MS = 7L * 24 * 60 * 60 * 1000
    private const val MAX_FILES = 5_000

    @Synchronized
    private fun dir(ctx: Context): File {
        val dir = File(ctx.filesDir, "lyrics")
        if (!dir.exists() && !File(ctx.cacheDir, "lyrics").renameTo(dir)) dir.mkdirs()
        return dir
    }

    private fun file(ctx: Context, key: String): File {
        val hash = MessageDigest.getInstance("SHA-1").digest(key.toByteArray())
            .joinToString("") { "%02x".format(it) }
        return File(dir(ctx), hash)
    }

    private fun candidatesFile(ctx: Context, title: String, artist: String) =
        file(ctx, "candidatas|${title.lowercase()}|${artist.lowercase()}")

    private fun expired(savedAt: Long) = System.currentTimeMillis() - savedAt > MISS_TTL_MS

    fun read(ctx: Context, key: String): LyricsResult? {
        val f = file(ctx, key)
        if (!f.exists()) return null
        return try {
            val text = f.readText()
            val nl = text.indexOf('\n').let { if (it < 0) text.length else it }
            val header = text.substring(0, nl).split('|')
            val body = if (nl < text.length) text.substring(nl + 1) else ""
            val result = when (header[0]) {
                "S" -> LyricsResult.Synced(
                    body.lineSequence().filter { it.isNotEmpty() }.map {
                        val tab = it.indexOf('\t')
                        LyricLine(it.substring(0, tab).toLong(), it.substring(tab + 1))
                    }.toList(),
                )
                "P" -> LyricsResult.Plain(body)
                "I" -> LyricsResult.Instrumental
                "N" -> if (expired(header[1].toLong())) {
                    f.delete(); null
                } else LyricsResult.None
                else -> null
            }
            if (result != null) f.setLastModified(System.currentTimeMillis())
            result
        } catch (e: Exception) {
            f.delete()
            null
        }
    }

    fun write(ctx: Context, key: String, result: LyricsResult) {
        val content = when (result) {
            is LyricsResult.Synced -> "S\n" + result.lines.joinToString("\n") {
                "${it.timeMs}\t${it.text.replace('\n', ' ')}"
            }
            is LyricsResult.Plain -> "P\n${result.text}"
            LyricsResult.Instrumental -> "I"
            LyricsResult.None -> "N|${System.currentTimeMillis()}"
        }
        save(file(ctx, key), content.toByteArray())
    }

    fun hasCandidates(ctx: Context, title: String, artist: String): Boolean {
        val f = candidatesFile(ctx, title, artist)
        return f.exists() && (f.length() > 0 || !expired(f.lastModified()))
    }

    fun readCandidates(ctx: Context, title: String, artist: String): List<LrcRecord>? {
        val f = candidatesFile(ctx, title, artist)
        if (f.length() == 0L) return null
        return try {
            val records = GZIPInputStream(f.inputStream()).use { Lrclib.decode(it.reader().readText()) }
            f.setLastModified(System.currentTimeMillis())
            records
        } catch (e: Exception) {
            f.delete()
            null
        }
    }

    fun writeCandidates(ctx: Context, title: String, artist: String, records: List<LrcRecord>) {
        val bytes = ByteArrayOutputStream()
        if (records.isNotEmpty()) GZIPOutputStream(bytes).use { it.write(Lrclib.encode(records).toByteArray()) }
        save(candidatesFile(ctx, title, artist), bytes.toByteArray())
    }

    private fun save(target: File, content: ByteArray) {
        val tmp = File(target.path + ".tmp")
        try {
            tmp.writeBytes(content)
            tmp.renameTo(target)
        } catch (e: IOException) {
            tmp.delete()
        }
    }

    fun trim(ctx: Context) {
        val files = dir(ctx).listFiles().orEmpty()
        if (files.size <= MAX_FILES) return
        files.map { it to it.lastModified() }
            .sortedBy { it.second }
            .take(files.size - MAX_FILES)
            .forEach { it.first.delete() }
    }
}
