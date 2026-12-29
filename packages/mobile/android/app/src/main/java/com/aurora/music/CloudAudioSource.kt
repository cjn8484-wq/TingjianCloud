package com.aurora.music

import android.media.MediaDataSource
import android.net.Uri
import androidx.annotation.RequiresApi
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

// Only opaque handles enter the queue and playback logs.
internal class CloudRequest(val url: String, val auth: String, val size: Long)

internal object CloudRequests {
    private val entries = LinkedHashMap<String, CloudRequest>()

    @Synchronized fun register(url: String, auth: String, size: Long): String? {
        val uri = Uri.parse(url)
        if (uri.scheme != "http" || uri.encodedAuthority != "127.0.0.1:19545" ||
            uri.path?.startsWith("/dav/") != true || uri.pathSegments.any { it == ".." } ||
            uri.query != null || uri.fragment != null || size <= 0 || !auth.startsWith("Basic ")) return null
        val key = "cloud-audio:" + UUID.randomUUID()
        entries[key] = CloudRequest(url, auth, size)
        if (entries.size > 512) entries.remove(entries.keys.first())
        return key
    }
    @Synchronized fun get(key: String) = entries[key]
    @Synchronized fun clear() = entries.clear()
}

@RequiresApi(23)
internal class CloudAudioSource(private val request: CloudRequest) : MediaDataSource() {
    private var connection: HttpURLConnection? = null
    private var input: InputStream? = null
    private var cursor = -1L
    private val head = ByteArray(128 * 1024)
    private var buffered = 0
    @Volatile private var closed = false

    override fun getSize() = request.size

    private fun disconnect() {
        connection?.disconnect()
        runCatching { input?.close() }
        input = null
        connection = null
        cursor = -1
    }

    private fun open(pos: Long) {
        disconnect()
        val conn = URL(request.url).openConnection() as HttpURLConnection
        connection = conn
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 8000
        conn.readTimeout = 15000
        conn.setRequestProperty("Authorization", request.auth)
        conn.setRequestProperty("Accept-Encoding", "identity")
        conn.setRequestProperty("Range", "bytes=$pos-")
        val status = conn.responseCode
        if (status == 206) {
            val range = conn.getHeaderField("Content-Range") ?: ""
            if (!range.startsWith("bytes $pos-") || !range.endsWith("/${request.size}")) throw IOException("Range mismatch")
        } else if (status != 200 || pos != 0L) throw IOException("Audio HTTP $status")
        input = conn.inputStream
        cursor = pos
    }

    @Synchronized override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int {
        if (size == 0) return 0
        if (closed || position < 0 || position >= request.size) return -1
        if (position < buffered) {
            val count = minOf(size, buffered - position.toInt())
            head.copyInto(buffer, offset, position.toInt(), position.toInt() + count)
            return count
        }
        val requested = minOf(size.toLong(), request.size - position).toInt()
        for (attempt in 0..1) {
            if (closed) return -1
            try {
                if (position != cursor) open(position)
                val count = input!!.read(buffer, offset, requested)
                if (count <= 0) throw IOException("Incomplete audio")
                cursor += count
                if (position == buffered.toLong() && buffered < head.size) {
                    val length = minOf(count, head.size - buffered)
                    buffer.copyInto(head, buffered, offset, offset + length)
                    buffered += length
                }
                return count
            } catch (e: IOException) {
                disconnect()
                if (attempt == 1) throw e
            }
        }
        return -1
    }

    override fun close() {
        closed = true
        connection?.disconnect()
        synchronized(this) { disconnect() }
    }
}
