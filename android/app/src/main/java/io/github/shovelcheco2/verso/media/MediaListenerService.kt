package io.github.shovelcheco2.verso.media

import android.service.notification.NotificationListenerService

/** Existe só porque o MediaSessionManager exige um listener de notificações ativo; nenhuma notificação é lida. */
class MediaListenerService : NotificationListenerService() {
    override fun onListenerConnected() {
        MediaWatcher.start(applicationContext)
    }
}
