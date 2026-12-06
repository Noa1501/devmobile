# Checklist sécurité — Signalement GMAO

Référence : **OWASP Mobile Top 10 (2024)**. Chaque point renvoie au code qui le met en œuvre.
✅ en place · ⚠️ limite connue / action manuelle

## Synthèse

| # | Point de contrôle | État | Où / comment |
|---|---|---|---|
| 1 | Aucune clé secrète dans le dépôt ni dans l'app | ✅ | `.env.local` ignoré par Git (`.env*.local`) ; historique Git vérifié |
| 2 | Clé `service_role` uniquement côté serveur | ✅ | Utilisée seulement dans l'Edge Function `gerer-utilisateur` (variable d'environnement Supabase) |
| 3 | Clé Google Maps hors du code | ✅ | Lue dans `.env.local` par `app.config.js`, jamais dans `app.json` |
| 4 | Clé Google Maps restreinte à l'app | ⚠️ | À faire dans Google Cloud : restriction Android (package + empreinte SHA-1 de release) |
| 5 | Règles d'accès côté serveur (RLS) sur toutes les tables | ✅ | `supabase/03…06*.sql` ; accès `anon` révoqué |
| 6 | Règles d'accès testées avec 2 comptes | ✅ | `supabase/tests/test_regles_acces.sql` (4 tests ✅) |
| 7 | Rôles et droits d'admin non modifiables par l'utilisateur | ✅ | Pas de droit `update` sur `profiles` ; changements via Edge Function réservée aux admins |
| 8 | Création de comptes réservée à l'admin, mot de passe provisoire aléatoire | ✅ | `crypto.getRandomValues` (Edge Function) ; changement obligatoire à la 1re connexion |
| 9 | Politique de mot de passe | ✅ | 8 caractères minimum + 1 chiffre (`nouveau-mdp.tsx`) |
| 10 | Session stockée de façon chiffrée | ✅ | `expo-secure-store` (Android Keystore / iOS Keychain) via `lib/secure-storage.ts` |
| 11 | Déverrouillage biométrique limité dans le temps | ✅ | Mot de passe redemandé après 30 jours (`lib/biometrics.ts`) |
| 12 | Actions sensibles confirmées par biométrie / code du téléphone | ✅ | Clôture d'intervention, suppression du compte (`signer()`) |
| 13 | Compte désactivé = connexion impossible | ✅ | Bannissement côté Supabase Auth (Edge Function, action `modifier`) |
| 14 | Suppression du compte par l'utilisateur | ✅ | Action `supprimer_moi` : l'identifiant vient du jeton vérifié, jamais de la requête |
| 15 | Données personnelles minimisées à la suppression | ✅ | Compte, nom, email, alertes supprimés ; historique anonymisé (`06_suppression_compte.sql`) |
| 16 | Photos privées | ✅ | Bucket `photos` privé, liens signés valables 1 h, envoi limité à son propre dossier, 5 Mo max, images seulement |
| 17 | Communications chiffrées | ✅ | HTTPS / WSS uniquement (Supabase, Google Maps) |
| 18 | Données hors-ligne protégées | ✅ | Dossier privé de l'app, rangé par utilisateur, effacé à la déconnexion complète et à la suppression du compte |
| 19 | Sauvegarde Android désactivée | ✅ | `android.allowBackup: false` (`app.json`) |
| 20 | Permissions minimales, demandées au moment utile | ✅ | Caméra, position « pendant l'utilisation », notifications ; micro désactivé |
| 21 | Pas de secrets ni de données personnelles dans les logs | ✅ | Aucun `console.log` dans `src/` |
| 22 | Pas d'ID séquentiels devinables exposés | ✅ | Identifiants UUID ; le numéro `ANO-0042` sert seulement à l'affichage, protégé par la RLS |
| 23 | Entrées validées côté serveur | ✅ | Contraintes SQL (`check`) sur catégorie, gravité, statut, étage, coordonnées, longueur des notes |
| 24 | Dépendances à jour, sans faille connue | ⚠️ | Vérifier avant le rendu avec `npm audit` |
| 25 | Protection du binaire (obfuscation) | ⚠️ | Non mise en place : le code JS est compilé en bytecode Hermes, non obfusqué. Acceptable car aucun secret n'est dans l'app |
| 26 | Contenu des notifications sur l'écran verrouillé | ⚠️ | Le titre et le lieu de l'alerte s'affichent ; réglable par l'utilisateur dans Android |

## Détail par risque OWASP

**M1 — Mauvaise gestion des identifiants**
Seules la clé publique Supabase (`anon`, conçue pour être dans l'app) et la clé Maps sont embarquées. La clé `service_role`, qui contourne toutes les règles, n'existe que dans l'Edge Function.

**M2 — Chaîne d'approvisionnement**
Paquets installés avec `npx expo install` (versions validées pour le SDK 57). `package-lock.json` versionné.

**M3 — Authentification / autorisation**
Supabase Auth (email + mot de passe), jeton JWT. Toute autorisation est vérifiée par PostgreSQL (RLS) : masquer un bouton dans l'app n'est jamais la seule protection.

**M4 — Validation des entrées**
Contraintes SQL côté serveur, requêtes paramétrées par le client Supabase (pas de SQL construit à la main).

**M5 — Communication**
HTTPS uniquement, aucun trafic en clair autorisé.

**M6 — Vie privée**
Position demandée seulement « pendant l'utilisation » et seulement pour situer un signalement. Suppression du compte disponible dans l'app. Voir la politique de confidentialité.

**M7 — Protection du binaire**
Limite assumée (voir point 25).

**M8 — Mauvaise configuration**
Sauvegarde Android désactivée, bucket privé, accès `anon` révoqué, Edge Function vérifiant le rôle à chaque appel.

**M9 — Stockage des données**
Jetons dans le stockage chiffré du système ; cache dans le dossier privé de l'app, effacé à la déconnexion.

**M10 — Cryptographie**
Aucune cryptographie maison : chiffrement fourni par le système (Keystore/Keychain) et TLS. Mots de passe hachés par Supabase Auth.

## Actions manuelles avant le rendu

- [ ] Restreindre la clé Google Maps (package `com.anonymous.gmao_mobile` + SHA-1 obtenu avec `cd android && ./gradlew signingReport`)
- [ ] `npm audit` et corriger ce qui est signalé
- [ ] Supabase → Authentication → activer la protection contre les mots de passe divulgués (si disponible sur l'offre)
- [ ] Vérifier qu'aucun fichier `.env*` n'apparaît dans `git status`
