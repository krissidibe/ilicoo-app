const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

/**
 * L'API est servie en HTTP (pas HTTPS). Android bloque le trafic non chiffré
 * par défaut hors build debug : sans ce flag, toutes les requêtes échouent en
 * release ("Network request failed"). À retirer dès que l'API passe en HTTPS.
 */
module.exports = function withAndroidCleartextTraffic(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$["android:usesCleartextTraffic"] = "true";
    return cfg;
  });
};
