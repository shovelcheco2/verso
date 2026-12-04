package io.github.shovelcheco2.verso

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import io.github.shovelcheco2.verso.lyrics.LyricsController
import io.github.shovelcheco2.verso.lyrics.LyricsUi
import io.github.shovelcheco2.verso.media.MediaWatcher
import io.github.shovelcheco2.verso.ui.LyricsRenderer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class MainActivity : Activity() {
    private lateinit var scope: CoroutineScope
    private lateinit var lyricsView: LyricsView
    private lateinit var controls: LinearLayout
    private lateinit var setup: ScrollView
    private lateinit var playButton: ImageButton
    private var forceHelp = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        scope = MainScope()

        lyricsView = LyricsView(this)
        controls = buildControls()
        setup = buildSetup()
        val info = ImageButton(this).apply {
            setImageResource(R.drawable.ic_info)
            background = null
            alpha = 0.7f
            contentDescription = "Como usar no carro"
            setOnClickListener {
                forceHelp = !forceHelp
                render(LyricsController.state.value)
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(lyricsView, FrameLayout.LayoutParams(-1, -1))
            addView(controls, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
            addView(setup, FrameLayout.LayoutParams(-1, -1))
            addView(info, FrameLayout.LayoutParams(dp(48), dp(48), Gravity.TOP or Gravity.END))
        }
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bars = insets.getInsets(android.view.WindowInsets.Type.systemBars())
            lyricsView.setPadding(bars.left, bars.top, bars.right, bars.bottom + dp(72))
            controls.setPadding(0, 0, 0, bars.bottom + dp(8))
            setup.setPadding(bars.left, bars.top + dp(16), bars.right, bars.bottom)
            (info.layoutParams as FrameLayout.LayoutParams).topMargin = bars.top
            info.requestLayout()
            insets
        }
        setContentView(root)

        LyricsController.start(this)
        scope.launch {
            LyricsController.state.collect {
                render(it)
                lyricsView.wake()
            }
        }
        scope.launch {
            MediaWatcher.playback.collect {
                val playing = it?.playing == true
                playButton.setImageResource(if (playing) R.drawable.ic_pause else R.drawable.ic_play)
                if (playing) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                lyricsView.wake()
            }
        }
    }

    override fun onResume() {
        super.onResume()
        MediaWatcher.start(this)
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun render(ui: LyricsUi) {
        val needsSetup = ui is LyricsUi.NoAccess
        setup.visibility = if (needsSetup || forceHelp) View.VISIBLE else View.GONE
        controls.visibility = if (needsSetup || forceHelp) View.GONE else View.VISIBLE
        setupPermissionButton.visibility = if (needsSetup) View.VISIBLE else View.GONE
    }

    private lateinit var setupPermissionButton: Button

    private fun buildControls(): LinearLayout {
        fun button(icon: Int, desc: String, onClick: () -> Unit) = ImageButton(this).apply {
            setImageResource(icon)
            contentDescription = desc
            background = null
            scaleType = android.widget.ImageView.ScaleType.CENTER_INSIDE
            setOnClickListener { onClick() }
        }
        playButton = button(R.drawable.ic_play, "Tocar ou pausar") { MediaWatcher.playPause() }.apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.argb(60, 255, 255, 255))
            }
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            addView(button(R.drawable.ic_previous, "Anterior") { MediaWatcher.previous() }, LinearLayout.LayoutParams(dp(64), dp(56)))
            addView(playButton, LinearLayout.LayoutParams(dp(60), dp(60)).apply { marginStart = dp(16); marginEnd = dp(16) })
            addView(button(R.drawable.ic_next, "Próxima") { MediaWatcher.next() }, LinearLayout.LayoutParams(dp(64), dp(56)))
        }
    }

    private fun buildSetup(): ScrollView {
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(48), dp(24), dp(32))
            setBackgroundColor(Color.rgb(16, 16, 20))
        }
        fun text(value: String, size: Float, bold: Boolean = false, alpha: Float = 1f) = TextView(this).apply {
            text = value
            setTextColor(Color.WHITE)
            this.alpha = alpha
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setLineSpacing(0f, 1.25f)
        }
        fun gap(h: Int) = View(this).apply { layoutParams = LinearLayout.LayoutParams(1, dp(h)) }

        column.addView(text("Verso", 30f, bold = true))
        column.addView(gap(16))
        column.addView(text("1. Permitir acesso à música atual", 18f, bold = true))
        column.addView(gap(6))
        column.addView(
            text(
                "O Verso lê só a música que está tocando (título, artista e tempo) " +
                    "pelo acesso a notificações do Android. Nenhuma notificação é lida ou guardada.",
                15f, alpha = 0.75f,
            ),
        )
        column.addView(gap(12))
        setupPermissionButton = Button(this).apply {
            text = "Permitir acesso"
            setOnClickListener { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        }
        column.addView(setupPermissionButton)
        column.addView(gap(8))
        column.addView(
            text(
                "Se a opção estiver bloqueada: Configurações → Apps → Verso → ⋮ (canto superior) → " +
                    "\"Permitir configurações restritas\". Depois tente de novo.",
                13f, alpha = 0.55f,
            ),
        )
        column.addView(gap(28))
        column.addView(text("2. Liberar no Android Auto", 18f, bold = true))
        column.addView(gap(6))
        column.addView(
            text(
                "O Android Auto só mostra apps instalados pela Play Store. Para o Verso aparecer no carro, " +
                    "ele precisa ser instalado como se viesse da loja, por sua conta e risco:\n" +
                    "• pelo celular: Obtainium com Shizuku (ou root), marcando \"Definir Google Play " +
                    "como a fonte de instalação\"\n" +
                    "• ou pelo computador: adb install -i com.android.vending Verso.apk\n\n" +
                    "Depois, nas configurações do Android Auto, toque 10 vezes em \"Versão\", abra " +
                    "⋮ → Configurações do desenvolvedor e marque \"Fontes desconhecidas\".",
                15f, alpha = 0.75f,
            ),
        )
        column.addView(gap(28))
        column.addView(text("No carro", 18f, bold = true))
        column.addView(gap(6))
        column.addView(
            text(
                "O áudio continua no seu app de música. O Verso mostra a letra e tem ⏮ ⏯ ⏭. " +
                    "Por ser exibido como app de navegação, enquanto ele está na tela o mapa sai da tela principal.",
                15f, alpha = 0.75f,
            ),
        )
        return ScrollView(this).apply {
            setBackgroundColor(Color.rgb(16, 16, 20))
            addView(column)
        }
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}

class LyricsView(context: Context) : View(context) {
    private val renderer = LyricsRenderer(resources.displayMetrics.density, sizeFactor = 0.075f)
    private val area = Rect()
    private var activeUntil = 0L

    fun wake() {
        activeUntil = SystemClock.uptimeMillis() + SETTLE_MS
        postInvalidateOnAnimation()
    }

    override fun onDraw(canvas: android.graphics.Canvas) {
        area.set(paddingLeft, paddingTop, width - paddingRight, height - paddingBottom)
        renderer.draw(
            canvas, area,
            LyricsController.state.value,
            MediaWatcher.playback.value,
            SystemClock.elapsedRealtime(),
            System.nanoTime(),
        )
        val active = MediaWatcher.playback.value?.playing == true || SystemClock.uptimeMillis() < activeUntil
        if (active && isAttachedToWindow && windowVisibility == VISIBLE) postInvalidateOnAnimation()
    }

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(visibility)
        if (visibility == VISIBLE) wake()
    }

    private companion object {
        const val SETTLE_MS = 1500L
    }
}
