package io.github.shovelcheco2.verso.lyrics

import java.text.Normalizer
import kotlin.math.abs

object Match {
    private const val VERSION_WORDS =
        "remaster(?:ed)?|version|versão|edit|live|ao vivo|en vivo|mono|stereo|demo|acoustic|acústico|deluxe|bonus|single|re-?recorded|anniversary|explicit|clean"

    private val suffixPatterns = listOf(
        Regex("""\s+-\s+(?:.*\b(?:$VERSION_WORDS)\b.*|from\s.*)$""", RegexOption.IGNORE_CASE),
        Regex("""\s*[(\[](?:feat\.?|ft\.?|featuring|with|part\.?)\s[^)\]]*[)\]]""", RegexOption.IGNORE_CASE),
        Regex("""\s*[(\[][^)\]]*\b(?:$VERSION_WORDS)\b[^)\]]*[)\]]""", RegexOption.IGNORE_CASE),
    )
    private val diacritics = Regex("""\p{Mn}+""")
    private val nonWord = Regex("""[^\p{L}\p{N}]+""")

    fun cleanTitle(title: String): String {
        var out = title
        for (p in suffixPatterns) out = out.replace(p, "")
        return out.trim().ifEmpty { title.trim() }
    }

    fun compareKey(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD)
            .replace(diacritics, "")
            .lowercase()
            .replace("&", " and ")
            .replace(nonWord, " ")
            .trim()

    private fun tokens(s: String) = s.split(' ').filter { it.isNotEmpty() }.toSet()

    fun similarity(a: String, b: String): Double {
        val x = tokens(a); val y = tokens(b)
        if (x.isEmpty() || y.isEmpty()) return 0.0
        return 2.0 * x.count { it in y } / (x.size + y.size)
    }

    fun overlap(a: String, b: String): Double {
        val x = tokens(a); val y = tokens(b)
        if (x.isEmpty() || y.isEmpty()) return 0.0
        return x.count { it in y }.toDouble() / minOf(x.size, y.size)
    }

    fun sameSong(c: LrcRecord, title: String, artist: String): Boolean =
        similarity(compareKey(cleanTitle(title)), compareKey(cleanTitle(c.trackName))) >= 0.6 &&
            overlap(compareKey(artist), compareKey(c.artistName)) >= 0.5 &&
            (c.syncedLyrics != null || c.plainLyrics != null || c.instrumental)

    fun pickBest(candidates: List<LrcRecord>, title: String, artist: String, durationSec: Double): LrcRecord? {
        val t = compareKey(cleanTitle(title))
        val a = compareKey(artist)
        var best: LrcRecord? = null
        var bestScore = Double.NEGATIVE_INFINITY
        for (c in candidates) {
            val diff = if (durationSec > 0) abs(c.duration - durationSec) else 0.0
            if (diff > 3 || !sameSong(c, title, artist)) continue
            val ts = similarity(t, compareKey(cleanTitle(c.trackName)))
            val ars = overlap(a, compareKey(c.artistName))
            val score = ts * 2 + ars + (if (c.syncedLyrics != null) 3 else 0) - diff * 0.1
            if (score > bestScore) {
                bestScore = score
                best = c
            }
        }
        return best
    }
}
