package io.github.shovelcheco2.verso.car

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Rect
import android.os.SystemClock
import android.os.Handler
import android.os.Looper
import androidx.car.app.AppManager
import androidx.car.app.CarAppService
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.SurfaceCallback
import androidx.car.app.SurfaceContainer
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.CarIcon
import androidx.car.app.model.Template
import androidx.car.app.navigation.model.NavigationTemplate
import androidx.car.app.validation.HostValidator
import androidx.core.content.edit
import androidx.core.graphics.drawable.IconCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import io.github.shovelcheco2.verso.R
import io.github.shovelcheco2.verso.lyrics.LyricsController
import io.github.shovelcheco2.verso.lyrics.LyricsResult
import io.github.shovelcheco2.verso.lyrics.LyricsUi
import io.github.shovelcheco2.verso.lyrics.track
import io.github.shovelcheco2.verso.media.MediaWatcher
import io.github.shovelcheco2.verso.ui.ClockFace
import io.github.shovelcheco2.verso.ui.LyricsRenderer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

class VersoCarAppService : CarAppService() {
    override fun createHostValidator(): HostValidator =
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
        } else {
            HostValidator.Builder(applicationContext)
                .addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample)
                .build()
        }

    override fun onCreateSession(): Session = VersoSession()
}

class VersoSession : Session() {
    override fun onCreateScreen(intent: Intent): Screen {
        LyricsController.start(carContext)
        return LyricsScreen(carContext)
    }
}

class LyricsScreen(carContext: CarContext) : Screen(carContext), SurfaceCallback, DefaultLifecycleObserver {

    private var surface: SurfaceContainer? = null
    private var renderer: LyricsRenderer? = null
    private var clock: ClockFace? = null
    private val prefs = carContext.getSharedPreferences("carro", Context.MODE_PRIVATE)
    private var clockChosen = prefs.getBoolean(CLOCK_KEY, false)
    private val visibleArea = Rect()
    private val area = Rect()
    private var looping = false
    private var scope: CoroutineScope? = null
    private var playing = false
    private var activeUntil = 0L

    // Handler em vez de Choreographer: o vsync do celular para quando a tela dele apaga.
    private val handler = Handler(Looper.getMainLooper())
    private val frameRunnable = object : Runnable {
        override fun run() {
            if (!looping) return
            drawFrame(System.nanoTime())
            val active = !showsClock(LyricsController.state.value) && playing || SystemClock.uptimeMillis() < activeUntil
            handler.postDelayed(this, if (active) FRAME_MS else IDLE_FRAME_MS)
        }
    }

    init {
        lifecycle.addObserver(this)
    }

    override fun onCreate(owner: LifecycleOwner) {
        carContext.getCarService(AppManager::class.java).setSurfaceCallback(this)
        val s = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        scope = s
        s.launch {
            MediaWatcher.playback.map { it?.playing == true }.distinctUntilChanged().collect {
                playing = it
                wake()
                invalidate()
            }
        }
        s.launch { LyricsController.state.collect { wake() } }
    }

    override fun onDestroy(owner: LifecycleOwner) {
        stopLoop()
        scope?.cancel()
        scope = null
    }

    override fun onGetTemplate(): Template {
        fun action(icon: Int, onClick: () -> Unit) = Action.Builder()
            .setIcon(CarIcon.Builder(IconCompat.createWithResource(carContext, icon)).build())
            .setOnClickListener(onClick)
            .build()

        val strip = ActionStrip.Builder()
            .addAction(action(R.drawable.ic_previous) { MediaWatcher.previous() })
            .addAction(action(if (playing) R.drawable.ic_pause else R.drawable.ic_play) { MediaWatcher.playPause() })
            .addAction(action(R.drawable.ic_next) { MediaWatcher.next() })
            .addAction(action(if (clockChosen) R.drawable.ic_lyrics else R.drawable.ic_clock) { toggleClock() })
            .build()

        return NavigationTemplate.Builder().setActionStrip(strip).build()
    }

    override fun onSurfaceAvailable(surfaceContainer: SurfaceContainer) {
        surface = surfaceContainer
        renderer = LyricsRenderer(surfaceContainer.dpi / 160f, sizeFactor = 0.05f)
        clock = ClockFace(carContext, surfaceContainer.dpi / 160f)
        startLoop()
    }

    private companion object {
        const val CLOCK_KEY = "relogio"
        const val FRAME_MS = 33L
        const val IDLE_FRAME_MS = 1000L
        const val SETTLE_MS = 1500L
    }

    override fun onSurfaceDestroyed(surfaceContainer: SurfaceContainer) {
        stopLoop()
        surface = null
    }

    override fun onVisibleAreaChanged(visibleArea: Rect) {
        this.visibleArea.set(visibleArea)
    }

    override fun onStableAreaChanged(stableArea: Rect) {
        if (visibleArea.isEmpty) visibleArea.set(stableArea)
    }

    private fun toggleClock() {
        clockChosen = !clockChosen
        prefs.edit { putBoolean(CLOCK_KEY, clockChosen) }
        wake()
        invalidate()
    }

    private fun missingLyricsNote(ui: LyricsUi): String? = when ((ui as? LyricsUi.Ready)?.result) {
        LyricsResult.None -> "Sem letra"
        LyricsResult.Instrumental -> "Instrumental"
        else -> null
    }

    private fun showsClock(ui: LyricsUi): Boolean =
        ui != LyricsUi.NoAccess && (clockChosen || ui == LyricsUi.Idle || missingLyricsNote(ui) != null)

    private fun wake() {
        activeUntil = SystemClock.uptimeMillis() + SETTLE_MS
        if (!looping) return
        handler.removeCallbacks(frameRunnable)
        handler.post(frameRunnable)
    }

    private fun startLoop() {
        if (looping) return
        looping = true
        handler.post(frameRunnable)
    }

    private fun stopLoop() {
        looping = false
        handler.removeCallbacks(frameRunnable)
    }

    private fun drawFrame(frameNanos: Long) {
        val container = surface ?: return
        val s = container.surface ?: return
        val r = renderer ?: return
        val c = clock ?: return
        if (!s.isValid) return
        if (visibleArea.isEmpty) area.set(0, 0, container.width, container.height) else area.set(visibleArea)
        val canvas = try {
            s.lockHardwareCanvas()
        } catch (e: Exception) {
            return
        }
        try {
            val ui = LyricsController.state.value
            val playback = MediaWatcher.playback.value
            val now = SystemClock.elapsedRealtime()
            if (showsClock(ui)) {
                c.draw(canvas, area, r.backgroundFor(ui.track), ui.track, playback, missingLyricsNote(ui), now)
            } else {
                r.draw(canvas, area, ui, playback, now, frameNanos)
            }
        } finally {
            s.unlockCanvasAndPost(canvas)
        }
    }
}
