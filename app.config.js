// Configuration dynamique : reprend app.json et ajoute la clé Google Maps
// lue dans .env.local (jamais écrite en clair dans un fichier versionné).
module.exports = ({ config }) => {
  const cle = process.env.GOOGLE_MAPS_API_KEY;
  if (!cle) {
    console.warn('⚠ GOOGLE_MAPS_API_KEY manquante dans .env.local : la carte Android restera grise.');
  }
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', { androidGoogleMapsApiKey: cle }]],
  };
};
