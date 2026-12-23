package io.github.shovelcheco2.verso.lyrics

import io.github.shovelcheco2.verso.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

data class LrcRecord(
    val trackName: String,
    val artistName: String,
    val duration: Double,
    val instrumental: Boolean,
    val plainLyrics: String?,
    val syncedLyrics: String?,
)

object Lrclib {
    private const val BASE = "https://lrclib.net/api"

    fun get(track: String, artist: String, album: String, durationSec: Double): LrcRecord? {
        val params = linkedMapOf("track_name" to track, "artist_name" to artist)
        if (album.isNotBlank()) params["album_name"] = album
        if (durationSec > 0) params["duration"] = Math.round(durationSec).toString()
        val body = fetch("$BASE/get?${query(params)}") ?: return null
        return parse(JSONObject(body))
    }

    fun search(params: Map<String, String>): List<LrcRecord> {
        val body = fetch("$BASE/search?${query(params)}") ?: return emptyList()
        val arr = JSONArray(body)
        return (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.let(::parse) }
    }

    private fun query(params: Map<String, String>) =
        params.entries.joinToString("&") { (k, v) -> "$k=${URLEncoder.encode(v, "UTF-8")}" }

    private fun fetch(url: String): String? {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8_000
            conn.readTimeout = 12_000
            conn.setRequestProperty("User-Agent", "Verso/${BuildConfig.VERSION_NAME} (+https://github.com/shovelcheco2/verso)")
            conn.setRequestProperty("Accept", "application/json")
            val code = conn.responseCode
            if (code == 404) return null
            if (code !in 200..299) throw IOException("LRCLIB respondeu $code")
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    fun encode(records: List<LrcRecord>): String = JSONArray(
        records.map {
            JSONObject()
                .put("trackName", it.trackName)
                .put("artistName", it.artistName)
                .put("duration", it.duration)
                .put("instrumental", it.instrumental)
                .put("plainLyrics", it.plainLyrics.takeIf { _ -> it.syncedLyrics == null })
                .put("syncedLyrics", it.syncedLyrics)
        },
    ).toString()

    fun decode(json: String): List<LrcRecord> {
        val arr = JSONArray(json)
        return (0 until arr.length()).mapNotNull { parse(arr.getJSONObject(it)) }
    }

    private fun JSONObject.stringOrNull(key: String): String? =
        if (isNull(key)) null else optString(key).takeIf { it.isNotEmpty() }

    private fun parse(o: JSONObject): LrcRecord? {
        val track = o.stringOrNull("trackName") ?: return null
        return LrcRecord(
            trackName = track,
            artistName = o.stringOrNull("artistName").orEmpty(),
            duration = o.optDouble("duration", 0.0),
            instrumental = o.optBoolean("instrumental", false),
            plainLyrics = o.stringOrNull("plainLyrics"),
            syncedLyrics = o.stringOrNull("syncedLyrics"),
        )
    }
}
