package io.github.shovelcheco2.verso.lyrics

data class LyricLine(val timeMs: Long, val text: String)

object LrcParser {
    private val leadingTime = Regex("""^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?]""")
    private val offsetTag = Regex("""^\[offset:\s*([+-]?\d+)\s*]$""", RegexOption.IGNORE_CASE)
    private val wordTime = Regex("""<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>""")
    private val spaces = Regex("""\s+""")

    fun parse(input: String): List<LyricLine> {
        var offset = 0L
        val out = mutableListOf<LyricLine>()
        for (raw in input.removePrefix("﻿").split('\n')) {
            val line = raw.trim()
            if (line.isEmpty()) continue

            val off = offsetTag.find(line)
            if (off != null) {
                offset = off.groupValues[1].toLong()
                continue
            }

            val times = mutableListOf<Long>()
            var rest = line
            while (true) {
                val m = leadingTime.find(rest) ?: break
                times += toMs(m.groupValues[1], m.groupValues[2], m.groupValues[3])
                rest = rest.substring(m.value.length)
            }
            if (times.isEmpty()) continue

            val text = rest.replace(wordTime, "").replace(spaces, " ").trim()
            times.forEach { out += LyricLine(it, text) }
        }
        // [offset] positivo adianta a letra.
        return out
            .map { if (offset != 0L) it.copy(timeMs = maxOf(0L, it.timeMs - offset)) else it }
            .sortedBy { it.timeMs }
    }

    private fun toMs(min: String, sec: String, frac: String): Long {
        val ms = when (frac.length) {
            0 -> 0L
            1 -> frac.toLong() * 100
            2 -> frac.toLong() * 10
            else -> frac.toLong()
        }
        return min.toLong() * 60_000 + sec.toLong() * 1000 + ms
    }

    fun indexAt(lines: List<LyricLine>, position: Long): Int {
        var lo = 0
        var hi = lines.size - 1
        var found = -1
        while (lo <= hi) {
            val mid = (lo + hi) ushr 1
            if (lines[mid].timeMs <= position) {
                found = mid
                lo = mid + 1
            } else {
                hi = mid - 1
            }
        }
        return found
    }
}
