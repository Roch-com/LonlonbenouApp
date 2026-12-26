package com.lonlonbenu.videos

import java.io.File
import java.io.InputStream
import java.security.GeneralSecurityException
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Sceller un fichier trop gros pour passer par le JavaScript.
 *
 * Format : `LBV1`, 32 octets de sel, puis des morceaux d'un mébioctet en
 * AES-256-GCM. La clé d'un fichier est tirée de celle du couple et du sel : elle
 * ne sert qu'à lui, un simple compteur suffit donc comme nonce. Le dernier
 * morceau est marqué, ce qui trahit un fichier tronqué.
 */
internal object Coffre {
  private val MARQUE = "LBV1".toByteArray(Charsets.US_ASCII)
  private const val SEL = 32
  private const val SCEAU = 16
  private const val MORCEAU = 1024 * 1024

  private fun cleDuFichier(cle: ByteArray, sel: ByteArray): SecretKeySpec {
    require(cle.size == 32) { "Clé de 32 octets attendue" }
    val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(cle, "HmacSHA256")) }
    mac.update("lonlonbenu/video/v1".toByteArray(Charsets.US_ASCII))
    return SecretKeySpec(mac.doFinal(sel), "AES")
  }

  private fun chiffre(mode: Int, cle: SecretKeySpec, rang: Int, dernier: Boolean): Cipher {
    val nonce = ByteArray(12)
    for (i in 0 until 4) nonce[7 + i] = (rang ushr (24 - 8 * i)).toByte()
    nonce[11] = if (dernier) 1 else 0
    return Cipher.getInstance("AES/GCM/NoPadding").apply {
      init(mode, cle, GCMParameterSpec(SCEAU * 8, nonce))
    }
  }

  /** Remplit `tampon` autant que possible. Rend le nombre d'octets lus. */
  private fun remplir(entree: InputStream, tampon: ByteArray): Int {
    var lus = 0
    while (lus < tampon.size) {
      val n = entree.read(tampon, lus, tampon.size - lus)
      if (n < 0) break
      lus += n
    }
    return lus
  }

  fun sceller(cle: ByteArray, clair: File, scelle: File) {
    val sel = ByteArray(SEL).also { SecureRandom().nextBytes(it) }
    val propre = cleDuFichier(cle, sel)
    val taille = clair.length()
    require(taille > 0) { "Fichier vide" }
    val morceaux = ((taille + MORCEAU - 1) / MORCEAU).toInt()

    clair.inputStream().use { entree ->
      scelle.outputStream().buffered().use { sortie ->
        sortie.write(MARQUE)
        sortie.write(sel)
        val tampon = ByteArray(MORCEAU)
        for (rang in 0 until morceaux) {
          val lus = remplir(entree, tampon)
          sortie.write(
            chiffre(Cipher.ENCRYPT_MODE, propre, rang, rang == morceaux - 1)
              .doFinal(tampon, 0, lus)
          )
        }
      }
    }
  }

  /** Essaie les clés dans l'ordre. Lève si aucune n'ouvre, ou si un octet a changé. */
  fun ouvrir(cles: List<ByteArray>, scelle: File, clair: File) {
    val corps = scelle.length() - MARQUE.size - SEL
    if (corps <= SCEAU) throw GeneralSecurityException("Vidéo illisible")
    val plein = MORCEAU + SCEAU
    val morceaux = ((corps + plein - 1) / plein).toInt()

    try {
      scelle.inputStream().use { entree ->
        val entete = ByteArray(MARQUE.size + SEL)
        remplir(entree, entete)
        if (!entete.copyOf(MARQUE.size).contentEquals(MARQUE)) {
          throw GeneralSecurityException("Vidéo illisible")
        }
        val sel = entete.copyOfRange(MARQUE.size, entete.size)
        val tampon = ByteArray(plein)

        clair.outputStream().buffered().use { sortie ->
          var propre: SecretKeySpec? = null
          for (rang in 0 until morceaux) {
            val lus = remplir(entree, tampon)
            val ouvrirAvec = { k: SecretKeySpec ->
              chiffre(Cipher.DECRYPT_MODE, k, rang, rang == morceaux - 1)
                .doFinal(tampon, 0, lus)
            }
            val connue = propre
            if (connue != null) {
              sortie.write(ouvrirAvec(connue))
              continue
            }
            // Le premier morceau désigne la bonne clé.
            for (cle in cles) {
              val essai = cleDuFichier(cle, sel)
              val octets = try {
                ouvrirAvec(essai)
              } catch (_: GeneralSecurityException) {
                continue
              }
              propre = essai
              sortie.write(octets)
              break
            }
            if (propre == null) throw GeneralSecurityException("Aucune clé n’ouvre cette vidéo")
          }
        }
      }
    } catch (erreur: Exception) {
      clair.delete()
      throw erreur
    }
  }
}
