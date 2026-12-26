package com.lonlonbenu.videos

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.Metadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.muxer.Muxer
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.DefaultMuxer
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

/**
 * Le lieu, la date et le modèle du téléphone ne partent pas avec la vidéo.
 * Media3 recopie sinon ce que la caméra y a inscrit.
 */
@OptIn(UnstableApi::class)
private class SansTraces(private val defaut: Muxer.Factory) : Muxer.Factory {
  override fun create(chemin: String): Muxer {
    val muxer = defaut.create(chemin)
    return object : Muxer by muxer {
      override fun addMetadataEntry(metadataEntry: Metadata.Entry) = Unit
    }
  }

  override fun getSupportedSampleMimeTypes(trackType: Int) =
    defaut.getSupportedSampleMimeTypes(trackType)
}

@OptIn(UnstableApi::class)
internal suspend fun compresser(
  contexte: Context,
  source: Uri,
  infos: InfosVideo,
  sortie: File,
  coteMax: Int,
  debit: Int,
  dureeMaxMs: Long,
  progres: (Int) -> Unit,
): Unit = withContext(Dispatchers.Main) {
  suspendCancellableCoroutine { suite ->
    val media = MediaItem.Builder().setUri(source)
    if (infos.dureeMs > dureeMaxMs) {
      media.setClippingConfiguration(
        MediaItem.ClippingConfiguration.Builder().setEndPositionMs(dureeMaxMs).build()
      )
    }
    val effets: List<Effect> =
      if (minOf(infos.largeur, infos.hauteur) > coteMax) {
        listOf(Presentation.createForShortSide(coteMax))
      } else {
        emptyList()
      }
    val element = EditedMediaItem.Builder(media.build())
      .setEffects(Effects(emptyList(), effets))
      .build()
    val composition = Composition.Builder(EditedMediaItemSequence.Builder(element).build())
      // Les téléphones récents filment en HDR, que l'autre ne saurait pas lire.
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()

    val horloge = Handler(Looper.getMainLooper())
    val transformer = Transformer.Builder(contexte)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(
        DefaultEncoderFactory.Builder(contexte)
          .setRequestedVideoEncoderSettings(
            VideoEncoderSettings.Builder().setBitrate(debit).build()
          )
          .build()
      )
      .setMuxerFactory(SansTraces(DefaultMuxer.Factory()))
      // Media3 abandonne après 25 s sans image écrite : trop court pour un
      // téléphone lent qui ouvre un long fichier.
      .setMaxDelayBetweenMuxerSamplesMs(60_000)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, resultat: ExportResult) {
          horloge.removeCallbacksAndMessages(null)
          if (suite.isActive) suite.resume(Unit)
        }

        override fun onError(
          composition: Composition,
          resultat: ExportResult,
          erreur: ExportException,
        ) {
          horloge.removeCallbacksAndMessages(null)
          if (suite.isActive) suite.resumeWithException(erreur)
        }
      })
      .build()

    suite.invokeOnCancellation {
      horloge.removeCallbacksAndMessages(null)
      horloge.post { transformer.cancel() }
    }

    transformer.start(composition, sortie.absolutePath)
    val avancement = ProgressHolder()
    horloge.post(object : Runnable {
      override fun run() {
        if (transformer.getProgress(avancement) == Transformer.PROGRESS_STATE_AVAILABLE) {
          progres(avancement.progress)
        }
        horloge.postDelayed(this, 400)
      }
    })
  }
}
