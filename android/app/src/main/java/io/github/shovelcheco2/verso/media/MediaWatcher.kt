package io.github.shovelcheco2.verso.media

import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationManagerCompat
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class Track(
    val title: String,
    val artist: String,
    val album: String,
    val durationMs: Long,
    val art: Bitmap?,
    val packageName: String,
) {
    val primaryArtist: String
        get() = primaryArtist(artist)

    val lyricsKey: String
        get() = "${title.lowercase()}|${artist.lowercase()}|${durationMs / 1000}"
}

data class Playback(
    val positionMs: Long,
    val updatedAt: Long,
    val speed: Float,
    val playing: Boolean,
) {
    fun positionAt(nowElapsed: Long): Long =
        if (playing) positionMs + ((nowElapsed - updatedAt) * speed).toLong() else positionMs
}

data class QueuedTrack(val title: String, val artist: String) {
    val primaryArtist: String
        get() = primaryArtist(artist)
}

private fun primaryArtist(artist: String) =
    artist.split(", ", " & ", " feat. ", " feat ", " ft. ").first().trim()

object MediaWatcher {
    private const val SPOTIFY = "com.spotify.music"

    private val _track = MutableStateFlow<Track?>(null)
    val track: StateFlow<Track?> = _track.asStateFlow()

    private val _upcoming = MutableStateFlow<List<QueuedTrack>>(emptyList())
    val upcoming: StateFlow<List<QueuedTrack>> = _upcoming.asStateFlow()

    private val _playback = MutableStateFlow<Playback?>(null)
    val playback: StateFlow<Playback?> = _playback.asStateFlow()

    private val _hasAccess = MutableStateFlow(false)
    val hasAccess: StateFlow<Boolean> = _hasAccess.asStateFlow()

    private val handler = Handler(Looper.getMainLooper())
    private var appContext: Context? = null
    private var manager: MediaSessionManager? = null
    private var controller: MediaController? = null

    private val sessionsListener = MediaSessionManager.OnActiveSessionsChangedListener { list ->
        pick(list.orEmpty())
    }

    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) {
            publishMetadata(controller)
            publishQueue(controller)
        }

        override fun onQueueChanged(queue: MutableList<MediaSession.QueueItem>?) = publishQueue(controller)

        override fun onPlaybackStateChanged(state: PlaybackState?) {
            publishPlayback(state)
            if (state?.state != PlaybackState.STATE_PLAYING) rescan()
        }

        override fun onSessionDestroyed() = rescan()
    }

    fun hasPermission(context: Context): Boolean =
        NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)

    fun start(context: Context) {
        val ctx = context.applicationContext
        appContext = ctx
        val granted = hasPermission(ctx)
        _hasAccess.value = granted
        if (!granted) return
        if (manager != null) {
            rescan()
            return
        }
        val m = ctx.getSystemService(MediaSessionManager::class.java) ?: return
        try {
            m.addOnActiveSessionsChangedListener(sessionsListener, component(ctx), handler)
            manager = m
            rescan()
        } catch (e: SecurityException) {
            _hasAccess.value = false
        }
    }

    fun playPause() {
        val c = controller ?: return
        if (c.playbackState?.state == PlaybackState.STATE_PLAYING) c.transportControls.pause()
        else c.transportControls.play()
    }

    fun next() {
        controller?.transportControls?.skipToNext()
    }

    fun previous() {
        controller?.transportControls?.skipToPrevious()
    }

    private fun component(ctx: Context) = ComponentName(ctx, MediaListenerService::class.java)

    private fun rescan() {
        val m = manager ?: return
        val ctx = appContext ?: return
        val list = try {
            m.getActiveSessions(component(ctx))
        } catch (e: SecurityException) {
            _hasAccess.value = false
            return
        }
        pick(list)
    }

    private fun pick(list: List<MediaController>) {
        val own = appContext?.packageName
        val candidates = list.filter { it.packageName != own }
        fun playing(c: MediaController) = c.playbackState?.state == PlaybackState.STATE_PLAYING
        val best = candidates.firstOrNull { playing(it) && it.packageName == SPOTIFY }
            ?: candidates.firstOrNull { playing(it) }
            ?: candidates.firstOrNull { it.packageName == SPOTIFY }
            ?: candidates.firstOrNull()

        if (best != null && best.sessionToken == controller?.sessionToken) return
        controller?.unregisterCallback(callback)
        controller = best
        best?.registerCallback(callback, handler)
        publishMetadata(best)
        publishQueue(best)
        publishPlayback(best?.playbackState)
    }

    private fun publishMetadata(c: MediaController?) {
        val md = c?.metadata
        val title = md?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        if (md == null || title.isBlank()) {
            _track.value = null
            return
        }
        _track.value = Track(
            title = title,
            artist = md.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST).orEmpty(),
            album = md.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty(),
            durationMs = md.getLong(MediaMetadata.METADATA_KEY_DURATION),
            art = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
                ?: md.getBitmap(MediaMetadata.METADATA_KEY_ART),
            packageName = c.packageName,
        )
    }

    private fun publishQueue(c: MediaController?) {
        val queue = c?.queue.orEmpty()
        val current = queue.indexOfFirst { it.queueId == c?.playbackState?.activeQueueItemId }
        _upcoming.value = queue.drop(current + 1).mapNotNull {
            val title = it.description.title?.toString().orEmpty()
            val artist = it.description.subtitle?.toString().orEmpty()
            if (title.isBlank() || artist.isBlank()) null else QueuedTrack(title, artist)
        }
    }

    private fun publishPlayback(state: PlaybackState?) {
        if (state == null) {
            _playback.value = null
            return
        }
        val playing = state.state == PlaybackState.STATE_PLAYING
        _playback.value = Playback(
            positionMs = state.position,
            updatedAt = state.lastPositionUpdateTime,
            speed = if (playing && state.playbackSpeed == 0f) 1f else state.playbackSpeed,
            playing = playing,
        )
    }
}
