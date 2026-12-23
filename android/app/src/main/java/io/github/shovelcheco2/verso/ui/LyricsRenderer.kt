package io.github.shovelcheco2.verso.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import androidx.core.graphics.ColorUtils
import io.github.shovelcheco2.verso.lyrics.LrcParser
import io.github.shovelcheco2.verso.lyrics.LyricLine
import io.github.shovelcheco2.verso.lyrics.LyricsResult
import io.github.shovelcheco2.verso.lyrics.LyricsUi
import io.github.shovelcheco2.verso.lyrics.track
import io.github.shovelcheco2.verso.media.Playback
import io.github.shovelcheco2.verso.media.Track
import kotlin.math.abs
import kotlin.math.exp

class LyricsRenderer(private val density: Float, private val sizeFactor: Float) {

    private val lyricPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        typeface = Typeface.create(Typeface.DEFAULT, 700, false)
    }
    private val plainPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        alpha = 225
        typeface = Typeface.create(Typeface.DEFAULT, 600, false)
    }
    private val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        typeface = Typeface.create(Typeface.DEFAULT, 650, false)
    }
    private val subPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        alpha = 165
    }
    private val artPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val artRect = RectF()

    private var background = DEFAULT_BG
    private var backgroundSource: Any? = null

    private var layouts: List<StaticLayout> = emptyList()
    private var tops = FloatArray(0)
    private var layoutSource: Any? = null
    private var layoutWidth = -1
    private var layoutSize = 0f

    private var plainLayout: StaticLayout? = null
    private var plainSource: Any? = null

    private var scroll = 0f
    private var lastIndex = Int.MIN_VALUE
    private var lastFrameNanos = 0L

    fun draw(canvas: Canvas, area: Rect, ui: LyricsUi, playback: Playback?, nowElapsed: Long, frameNanos: Long) {
        val track = ui.track
        canvas.drawColor(backgroundFor(track))

        val pad = (area.width() * 0.04f).coerceIn(12 * density, 28 * density)
        var top = area.top + pad
        if (track != null) top = drawHeader(canvas, area, pad, top, track) + pad * 0.6f
        val content = RectF(area.left + pad, top, area.right - pad, area.bottom - pad * 0.4f)
        if (content.width() <= 0 || content.height() <= 0) return

        val dt = if (lastFrameNanos == 0L) 0f else ((frameNanos - lastFrameNanos) / 1e6f).coerceIn(0f, 100f)
        lastFrameNanos = frameNanos

        when (ui) {
            LyricsUi.NoAccess -> status(canvas, content, "Falta uma permissão", "Abra o Verso no celular e permita o acesso.")
            LyricsUi.Idle -> status(canvas, content, "Nada tocando", "Dê play em qualquer app de música.")
            is LyricsUi.Loading -> status(canvas, content, "Buscando letra…", "")
            is LyricsUi.Failed -> status(
                canvas, content, "Sem conexão para buscar a letra",
                if (ui.retrying) "Tentando de novo…" else "Tente de novo na próxima música.",
            )
            is LyricsUi.Ready -> when (val r = ui.result) {
                is LyricsResult.Synced -> drawSynced(canvas, content, r.lines, playback, nowElapsed, dt)
                is LyricsResult.Plain -> drawPlain(canvas, content, r.text, ui.track, playback, nowElapsed, dt)
                LyricsResult.Instrumental -> status(canvas, content, "♪  Instrumental  ♪", "")
                LyricsResult.None -> status(canvas, content, "Letra não encontrada", ui.track.title)
            }
        }
    }

    private fun drawHeader(canvas: Canvas, area: Rect, pad: Float, top: Float, track: Track): Float {
        val titleSize = (area.width() * 0.032f).coerceIn(14 * density, 22 * density)
        titlePaint.textSize = titleSize
        subPaint.textSize = titleSize * 0.82f
        val artSize = titleSize * 2.6f
        var left = area.left + pad
        track.art?.let { bmp ->
            if (!bmp.isRecycled) {
                artRect.set(left, top, left + artSize, top + artSize)
                canvas.drawBitmap(bmp, null, artRect, artPaint)
                left += artSize + pad * 0.6f
            }
        }
        val width = (area.right - pad - left).coerceAtLeast(1f)
        val title = TextUtils.ellipsize(track.title, titlePaint, width, TextUtils.TruncateAt.END).toString()
        val artist = TextUtils.ellipsize(track.artist, subPaint, width, TextUtils.TruncateAt.END).toString()
        val textBlock = titleSize * 2.3f
        val textTop = top + (artSize - textBlock).coerceAtLeast(0f) / 2
        canvas.drawText(title, left, textTop + titleSize, titlePaint)
        canvas.drawText(artist, left, textTop + titleSize * 2.15f, subPaint)
        return top + maxOf(artSize, textBlock)
    }

    private fun lyricSize(content: RectF) =
        (content.width() * sizeFactor).coerceIn(20 * density, 46 * density)

    private fun drawSynced(canvas: Canvas, content: RectF, lines: List<LyricLine>, playback: Playback?, now: Long, dt: Float) {
        val size = lyricSize(content)
        val width = content.width().toInt()
        if (lines !== layoutSource || width != layoutWidth || size != layoutSize) {
            lyricPaint.textSize = size
            layouts = lines.map { build(it.text.ifEmpty { "♪" }, lyricPaint, width) }
            val gap = size * 0.55f
            tops = FloatArray(layouts.size)
            var y = 0f
            for (i in layouts.indices) {
                tops[i] = y
                y += layouts[i].height + gap
            }
            layoutSource = lines
            layoutWidth = width
            layoutSize = size
            lastIndex = Int.MIN_VALUE
        }
        if (layouts.isEmpty()) return

        val position = (playback?.positionAt(now) ?: 0L) + LEAD_MS
        val index = LrcParser.indexAt(lines, position)
        val anchor = index.coerceAtLeast(0)
        val target = content.top + content.height() * 0.40f - (tops[anchor] + layouts[anchor].height / 2f)

        scroll = if (lastIndex == Int.MIN_VALUE || abs(index - lastIndex) > 3) target
        else scroll + (target - scroll) * (1f - exp(-dt / 140f))
        lastIndex = index

        canvas.save()
        canvas.clipRect(content)
        for (i in layouts.indices) {
            val y = scroll + tops[i]
            val layout = layouts[i]
            if (y + layout.height < content.top) continue
            if (y > content.bottom) break
            val dist = if (index < 0) i + 1 else abs(i - index)
            lyricPaint.alpha = when (dist) {
                0 -> 255
                1 -> 115
                2 -> 80
                3 -> 60
                else -> 45
            }
            canvas.save()
            canvas.translate(content.left, y)
            layout.draw(canvas)
            canvas.restore()
        }
        canvas.restore()
    }

    private fun drawPlain(canvas: Canvas, content: RectF, text: String, track: Track, playback: Playback?, now: Long, dt: Float) {
        val size = lyricSize(content) * 0.75f
        val width = content.width().toInt()
        val layout = plainLayout
            ?.takeIf { text === plainSource && it.width == width && plainPaint.textSize == size }
            ?: run {
                plainPaint.textSize = size
                build(text, plainPaint, width).also {
                    plainLayout = it
                    plainSource = text
                    lastIndex = Int.MIN_VALUE
                }
            }
        val progress = if (track.durationMs > 0) {
            ((playback?.positionAt(now) ?: 0L).toFloat() / track.durationMs).coerceIn(0f, 1f)
        } else 0f
        val maxScroll = (layout.height - content.height() * 0.6f).coerceAtLeast(0f)
        val target = content.top - maxScroll * progress
        scroll = if (lastIndex == Int.MIN_VALUE) target else scroll + (target - scroll) * (1f - exp(-dt / 400f))
        lastIndex = 0
        canvas.save()
        canvas.clipRect(content)
        canvas.translate(content.left, scroll)
        layout.draw(canvas)
        canvas.restore()
    }

    private fun status(canvas: Canvas, content: RectF, title: String, sub: String) {
        val size = lyricSize(content) * 0.8f
        lyricPaint.alpha = 255
        lyricPaint.textSize = size
        val width = content.width().toInt()
        val t = build(title, lyricPaint, width, Layout.Alignment.ALIGN_CENTER)
        subPaint.textSize = size * 0.55f
        val s = if (sub.isNotEmpty()) build(sub, subPaint, width, Layout.Alignment.ALIGN_CENTER) else null
        val total = t.height + (s?.height?.plus(size * 0.4f) ?: 0f).toFloat()
        var y = content.top + (content.height() - total) / 2
        canvas.save()
        canvas.translate(content.left, y)
        t.draw(canvas)
        canvas.restore()
        if (s != null) {
            y += t.height + size * 0.4f
            canvas.save()
            canvas.translate(content.left, y)
            s.draw(canvas)
            canvas.restore()
        }
        layoutSource = null
        plainSource = null
    }

    private fun build(text: String, paint: TextPaint, width: Int, align: Layout.Alignment = Layout.Alignment.ALIGN_NORMAL) =
        StaticLayout.Builder.obtain(text, 0, text.length, paint, width.coerceAtLeast(1))
            .setAlignment(align)
            .setLineSpacing(0f, 1.08f)
            .setIncludePad(false)
            .build()

    fun backgroundFor(track: Track?): Int {
        val source: Any? = track?.art ?: track?.lyricsKey
        if (source !== backgroundSource) {
            backgroundSource = source
            background = track?.art?.let(::coverColor) ?: DEFAULT_BG
        }
        return background
    }

    companion object {
        const val LEAD_MS = 200L
        private val DEFAULT_BG = Color.rgb(20, 20, 24)

        fun coverColor(src: Bitmap): Int = try {
            val bmp = if (src.config == Bitmap.Config.HARDWARE) src.copy(Bitmap.Config.ARGB_8888, false) else src
            val small = Bitmap.createScaledBitmap(bmp, 24, 24, true)
            if (bmp !== src && bmp !== small) bmp.recycle()
            var r = 0.0; var g = 0.0; var b = 0.0; var total = 0.0
            val hsl = FloatArray(3)
            for (x in 0 until 24) for (y in 0 until 24) {
                val c = small.getPixel(x, y)
                ColorUtils.colorToHSL(c, hsl)
                val w = (0.15 + hsl[1]) * (if (hsl[2] in 0.08f..0.92f) 1.0 else 0.1)
                r += Color.red(c) * w; g += Color.green(c) * w; b += Color.blue(c) * w; total += w
            }
            if (small !== src) small.recycle()
            val avg = Color.rgb((r / total).toInt(), (g / total).toInt(), (b / total).toInt())
            ColorUtils.colorToHSL(avg, hsl)
            hsl[1] = minOf(hsl[1], 0.7f)
            hsl[2] = minOf(hsl[2], 0.3f)
            var out = ColorUtils.HSLToColor(hsl)
            while (ColorUtils.calculateLuminance(out) > 0.08 && hsl[2] > 0.02f) {
                hsl[2] -= 0.02f
                out = ColorUtils.HSLToColor(hsl)
            }
            out
        } catch (e: Exception) {
            DEFAULT_BG
        }
    }
}
