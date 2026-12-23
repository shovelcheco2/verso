package io.github.shovelcheco2.verso.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import android.text.format.DateFormat
import io.github.shovelcheco2.verso.media.Playback
import io.github.shovelcheco2.verso.media.Track
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ClockFace(private val context: Context, private val density: Float) {

    private val timePaint = text(600, 255)
    private val datePaint = text(400, 190)
    private val titlePaint = text(650, 255)
    private val artistPaint = text(400, 165)
    private val notePaint = text(400, 130)
    private val artPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    private val rect = RectF()

    private fun text(weight: Int, opacity: Int) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        alpha = opacity
        typeface = Typeface.create(Typeface.DEFAULT, weight, false)
    }

    fun draw(canvas: Canvas, area: Rect, background: Int, track: Track?, playback: Playback?, note: String?, nowElapsed: Long) {
        canvas.drawColor(background)
        val pad = (area.width() * 0.05f).coerceIn(14 * density, 40 * density)
        val height = area.height().toFloat()
        val art = track?.art?.takeIf { !it.isRecycled && area.width() > height * 1.3f }
        val artSize = if (art == null) 0f else minOf(height * 0.52f, area.width() * 0.32f)
        val gap = if (art == null) 0f else pad
        val maxText = area.width() - 2 * pad - artSize - gap
        if (maxText <= 0) return

        val now = Date()
        val locale = Locale.getDefault()
        val time = SimpleDateFormat(if (DateFormat.is24HourFormat(context)) "HH:mm" else "h:mm", locale).format(now)
        val date = SimpleDateFormat(DateFormat.getBestDateTimePattern(locale, "EEEEdMMM"), locale).format(now)

        timePaint.textSize = height * 0.26f
        val timeWidth = timePaint.measureText(time)
        if (timeWidth > maxText) timePaint.textSize *= maxText / timeWidth
        val unit = timePaint.textSize
        datePaint.textSize = unit * 0.24f
        titlePaint.textSize = unit * 0.27f
        artistPaint.textSize = unit * 0.22f

        val rows = buildList {
            add(Row(time, timePaint, 0.78f))
            add(Row(date, datePaint, 1.75f))
            if (track != null) {
                add(Row(track.title, titlePaint, 2.2f))
                if (track.artist.isNotBlank()) add(Row(track.artist, artistPaint, 1.4f))
            }
        }.map { it.copy(text = TextUtils.ellipsize(it.text, it.paint, maxText, TextUtils.TruncateAt.END).toString()) }

        val textWidth = rows.maxOf { it.paint.measureText(it.text) }
        val left = area.left + (area.width() - artSize - gap - textWidth) / 2
        if (art != null) {
            val top = area.exactCenterY() - artSize / 2
            rect.set(left, top, left + artSize, top + artSize)
            canvas.drawBitmap(art, null, rect, artPaint)
        }
        val textLeft = left + artSize + gap
        var baseline = area.exactCenterY() - rows.sumOf { it.advance.toDouble() }.toFloat() / 2
        for (row in rows) {
            baseline += row.advance
            val x = if (art == null) textLeft + (textWidth - row.paint.measureText(row.text)) / 2 else textLeft
            canvas.drawText(row.text, x, baseline, row.paint)
        }

        val barY = area.bottom - pad * 0.7f
        if (note != null) {
            notePaint.textSize = unit * 0.18f
            canvas.drawText(note, area.left + pad, barY - unit * 0.18f, notePaint)
        }
        if (track != null && playback != null && track.durationMs > 0) {
            val progress = (playback.positionAt(nowElapsed).toFloat() / track.durationMs).coerceIn(0f, 1f)
            val start = area.left + pad
            val end = area.right - pad
            barPaint.strokeWidth = 3 * density
            barPaint.alpha = 60
            canvas.drawLine(start, barY, end, barY, barPaint)
            barPaint.alpha = 220
            canvas.drawLine(start, barY, start + (end - start) * progress, barY, barPaint)
        }
    }

    private data class Row(val text: String, val paint: TextPaint, val lineHeight: Float) {
        val advance: Float get() = paint.textSize * lineHeight
    }
}
