package io.github.shovelcheco2.verso.lyrics

import android.content.Context
import io.github.shovelcheco2.verso.media.MediaWatcher
import io.github.shovelcheco2.verso.media.QueuedTrack
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import org.json.JSONException
import java.io.IOException

/**
 * A fila não informa a duração, então são guardadas as versões possíveis de cada música;
 * a escolha fica para quando ela tocar e a duração for conhecida.
 */
object LyricsPrefetcher {
    private const val MAX_AHEAD = 50
    private const val MAX_VERSIONS = 8
    private const val MAX_FAILURES = 3
    private const val SETTLE_MS = 3_000L
    private const val INTERVAL_MS = 500L

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var started = false

    @Synchronized
    fun start(context: Context) {
        if (started) return
        started = true
        val ctx = context.applicationContext
        scope.launch {
            combine(MediaWatcher.track, MediaWatcher.upcoming) { track, queue -> track?.lyricsKey to queue }
                .distinctUntilChanged()
                .collectLatest { (_, queue) ->
                    delay(SETTLE_MS)
                    download(ctx, queue.take(MAX_AHEAD))
                }
        }
    }

    private suspend fun download(ctx: Context, queue: List<QueuedTrack>) {
        val missing = queue.distinct().filterNot { LyricsCache.hasCandidates(ctx, it.title, it.artist) }
        var failures = 0
        for (track in missing) {
            try {
                LyricsCache.writeCandidates(ctx, track.title, track.artist, versions(track))
                failures = 0
            } catch (e: IOException) {
                failures++
            } catch (e: JSONException) {
                failures++
            }
            if (failures == MAX_FAILURES) break
            delay(INTERVAL_MS)
        }
        if (missing.isNotEmpty()) LyricsCache.trim(ctx)
    }

    private fun versions(track: QueuedTrack): List<LrcRecord> {
        val title = Match.cleanTitle(track.title)
        val artist = track.primaryArtist
        val searches = listOf(
            mapOf("track_name" to title, "artist_name" to artist),
            mapOf("q" to "$title $artist"),
        )
        for (params in searches) {
            val found = Lrclib.search(params).filter { Match.sameSong(it, track.title, track.artist) }
            if (found.isEmpty()) continue
            return found.sortedByDescending { it.syncedLyrics != null }
                .distinctBy { it.duration.toInt() }
                .take(MAX_VERSIONS)
        }
        return emptyList()
    }
}
