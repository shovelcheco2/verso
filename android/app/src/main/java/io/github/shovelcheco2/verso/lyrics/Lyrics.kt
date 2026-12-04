package io.github.shovelcheco2.verso.lyrics

import android.content.Context
import io.github.shovelcheco2.verso.media.MediaWatcher
import io.github.shovelcheco2.verso.media.Track
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.security.MessageDigest

sealed interface LyricsResult {
    data class Synced(val lines: List<LyricLine>) : LyricsResult
    data class Plain(val text: String) : LyricsResult
    data object Instrumental : LyricsResult
    data object None : LyricsResult
}

sealed interface LyricsUi {
    data object NoAccess : LyricsUi
    data object Idle : LyricsUi
    data class Loading(val track: Track) : LyricsUi
    data class Ready(val track: Track, val result: LyricsResult) : LyricsUi
    data class Failed(val track: Track, val retrying: Boolean) : LyricsUi
}

val LyricsUi.track: Track?
    get() = when (this) {
        is LyricsUi.Loading -> track
        is LyricsUi.Ready -> track
        is LyricsUi.Failed -> track
        else -> null
    }

object LyricsController {
    private val _state = MutableStateFlow<LyricsUi>(LyricsUi.Idle)
    val state: StateFlow<LyricsUi> = _state.asStateFlow()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var started = false
    private var job: Job? = null
    private var key: String? = null

    private const val MAX_RETRIES = 3
    private const val RETRY_MS = 15_000L

    fun start(context: Context) {
        val ctx = context.applicationContext
        MediaWatcher.start(ctx)
        if (started) return
        started = true
        scope.launch {
            combine(MediaWatcher.hasAccess, MediaWatcher.track) { access, track -> access to track }
                .collect { (access, track) -> update(ctx, access, track) }
        }
    }

    private fun update(ctx: Context, access: Boolean, track: Track?) {
        if (!access || track == null) {
            job?.cancel()
            key = null
            _state.value = if (!access) LyricsUi.NoAccess else LyricsUi.Idle
            return
        }
        if (track.lyricsKey == key) {
            _state.value = when (val s = _state.value) {
                is LyricsUi.Loading -> s.copy(track = track)
                is LyricsUi.Ready -> s.copy(track = track)
                is LyricsUi.Failed -> s.copy(track = track)
                else -> s
            }
            return
        }
        key = track.lyricsKey
        job?.cancel()
        load(ctx, track)
    }

    private fun load(ctx: Context, track: Track, attempt: Int = 0) {
        _state.value = LyricsUi.Loading(track)
        job = scope.launch {
            try {
                val result = LyricsResolver.resolve(ctx, track)
                if (key == track.lyricsKey) _state.value = LyricsUi.Ready(track, result)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (key != track.lyricsKey) return@launch
                _state.value = LyricsUi.Failed(track, retrying = attempt < MAX_RETRIES)
                if (attempt >= MAX_RETRIES) return@launch
                delay(RETRY_MS shl attempt)
                if (key == track.lyricsKey) load(ctx, track, attempt + 1)
            }
        }
    }
}

object LyricsResolver {
    suspend fun resolve(ctx: Context, track: Track): LyricsResult = withContext(Dispatchers.IO) {
        LyricsCache.read(ctx, track.lyricsKey)?.let { return@withContext it }
        val result = lookup(track)
        LyricsCache.write(ctx, track.lyricsKey, result)
        result
    }

    private fun toResult(r: LrcRecord): LyricsResult {
        r.syncedLyrics?.let { raw ->
            val lines = LrcParser.parse(raw)
            if (lines.any { it.text.isNotEmpty() }) return LyricsResult.Synced(lines)
        }
        if (r.instrumental) return LyricsResult.Instrumental
        r.plainLyrics?.trim()?.takeIf { it.isNotEmpty() }?.let { return LyricsResult.Plain(it) }
        return LyricsResult.None
    }

    private fun lookup(track: Track): LyricsResult {
        val artist = track.primaryArtist
        val durationSec = track.durationMs / 1000.0
        val title = Match.cleanTitle(track.title)
        var plain: LyricsResult? = null
        var failed = false

        val attempts: List<() -> LrcRecord?> = listOf(
            { Lrclib.get(track.title, artist, track.album, durationSec) },
            {
                Match.pickBest(
                    Lrclib.search(mapOf("track_name" to title, "artist_name" to artist)),
                    track.title, track.artist, durationSec,
                )
            },
            {
                Match.pickBest(Lrclib.search(mapOf("q" to "$title $artist")), track.title, track.artist, durationSec)
            },
        )

        for (attempt in attempts) {
            try {
                val record = attempt() ?: continue
                val res = toResult(record)
                if (res is LyricsResult.Synced || res is LyricsResult.Instrumental) return res
                if (res is LyricsResult.Plain && plain == null) plain = res
            } catch (e: IOException) {
                failed = true
            } catch (e: org.json.JSONException) {
                failed = true
            }
        }
        plain?.let { return it }
        if (failed) throw IOException("LRCLIB indisponível")
        return LyricsResult.None
    }
}

/** Ausências expiram em 7 dias porque o acervo do LRCLIB continua crescendo. */
object LyricsCache {
    private const val MISS_TTL_MS = 7L * 24 * 60 * 60 * 1000

    private fun file(ctx: Context, key: String): File {
        val dir = File(ctx.cacheDir, "lyrics").apply { mkdirs() }
        val hash = MessageDigest.getInstance("SHA-1").digest(key.toByteArray())
            .joinToString("") { "%02x".format(it) }
        return File(dir, hash)
    }

    fun read(ctx: Context, key: String): LyricsResult? {
        val f = file(ctx, key)
        if (!f.exists()) return null
        return try {
            val text = f.readText()
            val nl = text.indexOf('\n').let { if (it < 0) text.length else it }
            val header = text.substring(0, nl).split('|')
            val body = if (nl < text.length) text.substring(nl + 1) else ""
            when (header[0]) {
                "S" -> LyricsResult.Synced(
                    body.lineSequence().filter { it.isNotEmpty() }.map {
                        val tab = it.indexOf('\t')
                        LyricLine(it.substring(0, tab).toLong(), it.substring(tab + 1))
                    }.toList(),
                )
                "P" -> LyricsResult.Plain(body)
                "I" -> LyricsResult.Instrumental
                "N" -> if (System.currentTimeMillis() - header[1].toLong() > MISS_TTL_MS) {
                    f.delete(); null
                } else LyricsResult.None
                else -> null
            }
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
        try {
            file(ctx, key).writeText(content)
        } catch (e: IOException) {
        }
    }
}
