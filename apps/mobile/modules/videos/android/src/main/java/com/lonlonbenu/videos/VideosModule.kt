package com.lonlonbenu.videos

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal data class InfosVideo(val largeur: Int, val hauteur: Int, val dureeMs: Long)

/** Pôle ⑤ — réduire et sceller une vidéo sur le téléphone, puis la rouvrir. */
class VideosModule : Module() {
  private val contexte: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun <T> lire(source: Uri, action: (MediaMetadataRetriever) -> T): T {
    val lecteur = MediaMetadataRetriever()
    try {
      lecteur.setDataSource(contexte, source)
      return action(lecteur)
    } finally {
      lecteur.release()
    }
  }

  private fun infos(source: Uri): InfosVideo = lire(source) { l ->
    fun nombre(cle: Int) = l.extractMetadata(cle)?.toLongOrNull() ?: 0L
    InfosVideo(
      nombre(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH).toInt(),
      nombre(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT).toInt(),
      nombre(MediaMetadataRetriever.METADATA_KEY_DURATION),
    )
  }

  private fun fichier(adresse: String) =
    File(requireNotNull(Uri.parse(adresse).path) { "Adresse illisible" })

  private fun cles(base64: List<String>) = base64.map { Base64.decode(it, Base64.DEFAULT) }

  override fun definition() = ModuleDefinition {
    Name("LonlonbenuVideos")
    Events("progres")

    /** Une image de la vidéo, en JPEG, dans le cache. */
    AsyncFunction("apercu") Coroutine { source: String ->
      withContext(Dispatchers.IO) {
        val image = lire(Uri.parse(source)) { l ->
          l.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        } ?: throw IllegalStateException("Vidéo sans image")
        val sortie = File(contexte.cacheDir, "apercu-${UUID.randomUUID()}.jpg")
        sortie.outputStream().use { image.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        image.recycle()
        Uri.fromFile(sortie).toString()
      }
    }

    /**
     * Réduit, puis scelle dans `destination`. La version réduite en clair est
     * effacée quoi qu'il arrive. Rend la durée gardée, en millisecondes.
     */
    AsyncFunction("preparer") Coroutine {
        source: String, destination: String, cle: String, coteMax: Int, debit: Int, dureeMaxMs: Int ->
      val adresse = Uri.parse(source)
      val infos = withContext(Dispatchers.IO) { infos(adresse) }
      val reduite = File(contexte.cacheDir, "reduite-${UUID.randomUUID()}.mp4")
      try {
        compresser(contexte, adresse, infos, reduite, coteMax, debit, dureeMaxMs.toLong()) {
          sendEvent("progres", mapOf("pourcent" to it))
        }
        withContext(Dispatchers.IO) {
          val duree = infos(Uri.fromFile(reduite)).dureeMs
          Coffre.sceller(cles(listOf(cle)).first(), reduite, fichier(destination))
          duree.toDouble()
        }
      } finally {
        reduite.delete()
      }
    }

    /** Ouvre dans `destination`, avec la première clé qui convient. */
    AsyncFunction("ouvrir") Coroutine { source: String, destination: String, essais: List<String> ->
      withContext(Dispatchers.IO) {
        Coffre.ouvrir(cles(essais), fichier(source), fichier(destination))
      }
    }
  }
}
