# Signalement GMAO

Application mobile de **signalement d'anomalies et de maintenance** (GMAO) pour les agents d'un site (parc, bâtiment, entrepôt…).
Un agent photographie un problème, l'app le situe (GPS + **étage**), un technicien est alerté, se fait **guider jusqu'au lieu**, intervient et clôture en signant avec son empreinte.

> Projet M2 Dev Mobile — Expo SDK 57 · Expo Router · Supabase · TypeScript

<p>
  <img src="docs/ecran-liste.png" width="200" alt="Liste des signalements">
  <img src="docs/ecran-signaler.png" width="200" alt="Signaler une anomalie">
  <img src="docs/ecran-guidage.png" width="200" alt="Guidage vers l'anomalie">
  <img src="docs/ecran-carte.png" width="200" alt="Carte des anomalies">
</p>

---

## Fonctionnalités

| Rôle | Ce qu'il peut faire |
|---|---|
| **Signaleur** | Signaler (photo, position GPS, zone, étage, gravité), suivre ses signalements, confirmer « c'est réparé » |
| **Technicien** | Tout ce que fait le signaleur + prendre en charge, se faire guider jusqu'au lieu, clôturer (pièces, note, signature biométrique), gérer le registre du matériel |
| **Admin** | Tout ce que fait le technicien + créer les comptes (mot de passe provisoire), réinitialiser, désactiver |

**Fonctionnalités natives du téléphone** : appareil photo, GPS, notifications, biométrie (empreinte / Face ID).

**Aussi** : mode sombre, carte satellite avec filtres, alertes en temps réel, **mode hors-ligne** (données en cache + signalements envoyés automatiquement au retour du réseau), suppression du compte, accessibilité (TalkBack / VoiceOver).

---

## Installation

### Prérequis
- Node.js 20+ et npm
- Android Studio (SDK Android, Java 17) et un téléphone Android en débogage USB ou un émulateur
- Un projet [Supabase](https://supabase.com)
- Une clé API Google Maps (SDK Maps for Android activé)

### 1. Cloner et installer
```bash
git clone https://github.com/Noa1501/devmobile.git
cd devmobile
npm install
```

### 2. Variables d'environnement
Créer un fichier **`.env.local`** à la racine (il est ignoré par Git) :
```bash
EXPO_PUBLIC_SUPABASE_URL=https://<projet>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<clé anon publique>
GOOGLE_MAPS_API_KEY=<clé Google Maps>
```
> Seule la clé **anon** (publique) va dans l'app. La clé `service_role` ne doit **jamais** y figurer.

### 3. Base de données Supabase
Dans **Supabase → SQL Editor**, exécuter les fichiers de `supabase/` **dans cet ordre** :

| Ordre | Fichier | Contenu |
|---|---|---|
| 1 | `schema.sql` | Profils et rôles |
| 2 | `02_admin.sql` | Rôle admin, comptes actifs, mot de passe provisoire |
| 3 | `03_signalements.sql` | Matériel, signalements, interventions, photos, règles d'accès (RLS) |
| 4 | `04_alertes.sql` | Alertes automatiques |
| 5 | `05_lieux.sql` puis `05b_lieux_complement.sql` | Zone, étage, position GPS |
| 6 | `06_suppression_compte.sql` | Suppression de compte avec anonymisation |

**Premier administrateur** : créer son compte dans *Authentication → Users → Add user* (cocher *Auto confirm*), puis exécuter la dernière ligne de `02_admin.sql` avec son email.

### 4. Edge Function (gestion des comptes)
```bash
npx supabase login
npx supabase link --project-ref <ref-du-projet>
npx supabase functions deploy gerer-utilisateur
```

### 5. Lancer l'application
L'app utilise des modules natifs : elle ne fonctionne pas dans Expo Go, il faut un build.
```bash
npx expo prebuild --clean --platform android
npx expo run:android --variant release
```
L'APK généré se trouve dans `android/app/build/outputs/apk/release/`.

> **Compte de démo** : fourni séparément avec le rendu (jamais dans le dépôt).

---

## Tests

| Type | Outil | Fichiers | Commande |
|---|---|---|---|
| 3 unitaires | Jest (`jest-expo`) | `src/lib/__tests__/` | `npm test` |
| 2 de composant | React Native Testing Library | `src/components/faille/__tests__/` | `npm test` |
| 1 de bout en bout | Maestro | `.maestro/signaler.yaml` | `maestro test .maestro/signaler.yaml -e EMAIL=… -e MDP=…` |
| Règles d'accès (2 comptes) | SQL (RLS) | `supabase/tests/test_regles_acces.sql` | Supabase → SQL Editor |

Le test des règles d'accès se fait passer pour un signaleur, un technicien et un visiteur non connecté, avec le même jeton que l'app, et vérifie que **la base de données elle-même** refuse ce qui est interdit :

![Résultat du test des règles d'accès](docs/test-regles-acces.png)

---

## Architecture

```mermaid
flowchart LR
  subgraph Telephone["📱 Application (Expo / React Native)"]
    UI["Écrans<br/>src/app (Expo Router)"]
    COMP["Composants<br/>src/components/faille"]
    LIB["Logique<br/>src/lib"]
    PROV["Providers<br/>auth · alertes · synchro"]
    LOCAL[("Stockage local<br/>SecureStore · cache · file d'attente")]
    NATIF["Capteurs<br/>caméra · GPS · boussole<br/>biométrie · notifications"]
  end

  subgraph Supabase["☁️ Supabase"]
    AUTH["Auth (JWT)"]
    DB[("PostgreSQL<br/>+ règles RLS<br/>+ triggers")]
    RT["Realtime"]
    ST[("Storage<br/>photos privées")]
    EF["Edge Function<br/>gerer-utilisateur"]
  end

  MAPS["🗺️ Google Maps"]

  UI --> COMP --> LIB
  UI --> PROV --> LIB
  LIB <--> LOCAL
  LIB <--> NATIF
  LIB -- "HTTPS + jeton" --> AUTH
  LIB -- "requêtes" --> DB
  DB -- "changements" --> RT -- "WebSocket" --> PROV
  LIB -- "photos" --> ST
  LIB -- "comptes (admin)" --> EF -- "clé service_role" --> AUTH
  UI --> MAPS
```

### Organisation du code
```
src/
├── app/                    Écrans (1 fichier = 1 route, Expo Router)
│   ├── (onglets)/          Barre d'onglets : liste, tâches, équipe, carte, registre, alertes
│   ├── signalement/[id]    Fiche d'un signalement
│   ├── cloture/[id]        Clôture d'une intervention
│   ├── materiel/           Registre : fiche, création, modification
│   ├── guidage.tsx         Guidage vers l'anomalie (flèche, étage, zone de recherche)
│   └── signaler.tsx        Nouveau signalement
├── components/faille/      Composants de l'interface (verre, panneaux, lieu, états hors-ligne…)
├── lib/                    Logique sans interface : accès Supabase, lieu, GPS, cache, file d'attente
├── providers/              État partagé : session, alertes temps réel, synchronisation hors-ligne
└── theme/                  Couleurs (clair / sombre), polices, tailles de toucher
supabase/                   Schéma SQL, règles d'accès, Edge Function, test des règles
.maestro/                   Test de bout en bout
```

### Données
| Table | Rôle |
|---|---|
| `profiles` | Un profil par compte : nom, email, rôle, actif |
| `signalements` | Anomalies : catégorie, gravité, statut, photo, zone, étage, position GPS |
| `equipements` | Registre du matériel, avec position et état calculé |
| `interventions` | Historique signé des réparations (jamais modifié) |
| `confirmations` | « Moi aussi je l'ai vu » |
| `alertes` | Notifications créées par le serveur (triggers) |

Les droits sont appliqués **par PostgreSQL (RLS)**, pas seulement par l'interface : un signaleur ne peut ni prendre en charge, ni modifier un rôle, même en appelant l'API directement.

---

## Choix techniques

| Choix | Pourquoi |
|---|---|
| **Expo SDK 57 + Expo Router** | Navigation par fichiers, routes typées, development build pour les modules natifs |
| **Supabase** (plutôt qu'Appwrite ou un serveur maison) | PostgreSQL + règles RLS déclaratives, temps réel, stockage et Edge Functions dans un seul service |
| **Règles d'accès dans la base (RLS)** | La sécurité ne dépend pas de l'app : elle tient même si l'API est appelée directement |
| **Edge Function pour l'admin** | La clé `service_role` reste sur le serveur ; l'Edge Function vérifie le rôle à chaque appel |
| **`expo-secure-store`** | Session chiffrée par le système (Keystore / Keychain), découpée en morceaux car la session dépasse la taille maximale |
| **Biométrie** | Déverrouillage rapide (valable 30 jours) et signature des clôtures et de la suppression de compte |
| **React Compiler** | Mémoïsation automatique, sans `useMemo` / `useCallback` manuels |
| **FlashList** | Listes longues fluides (recyclage des cellules) |
| **react-native-maps (Google)** | Vraie carte satellite pour situer les anomalies en extérieur |
| **Guidage GPS + boussole + filtre de Kalman** | Flèche façon AirTag, positions lissées ; zone de recherche avec photo près du but, car le GPS n'est précis qu'à ±10–20 m |
| **Étage saisi à la main et obligatoire** | Le GPS ne connaît pas l'étage : c'est l'information clé dans un bâtiment |
| **Hors-ligne : cache + file d'attente** | Un signalement fait dans un sous-sol sans réseau n'est jamais perdu ; identifiant généré sur le téléphone pour éviter les doublons au renvoi |
| **`expo-network`** | Détection du réseau maintenue avec le SDK Expo |
| **Panneaux maison au lieu d'`Alert`** | Confirmations lisibles, accessibles et cohérentes avec le thème |
| **Police Atkinson Hyperlegible** | Conçue pour la lisibilité, y compris pour les personnes malvoyantes |
| **Jest + Testing Library + Maestro** | Tests rapides de la logique et des composants, et un vrai parcours sur le téléphone |

---

## Accessibilité
- Libellés et rôles pour le lecteur d'écran (TalkBack / VoiceOver) sur les boutons, champs, onglets et photos
- Zones de toucher d'au moins 48 px (`hitSlop` sur les petits boutons)
- Contrastes vérifiés en clair et en sombre, mode sombre automatique
- Annonce vocale du passage hors-ligne

## Sécurité
Voir **[SECURITE.md](SECURITE.md)** : checklist OWASP Mobile Top 10.

## Développement avec l'IA
Voir **[DOC_IA.md](DOC_IA.md)** : ce qui a guidé l'IA et comment j'ai travaillé avec elle.

## Limites connues
- GPS de téléphone : précision de ±10 à 20 m, moindre à l'intérieur ; d'où la zone de recherche et l'étage obligatoire
- Notifications quand l'app est **fermée** non mises en place (nécessite Firebase Cloud Messaging) ; les alertes arrivent en temps réel quand l'app est ouverte, et sont rattrapées à l'ouverture
- Fond de carte satellite indisponible hors-ligne (seules les zones déjà vues restent en mémoire)
