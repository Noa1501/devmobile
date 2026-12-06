# Développement avec l'IA

Ce document explique ce qui a guidé l'IA pendant le projet et comment j'ai travaillé avec elle.

## Outils utilisés

| Outil | Rôle |
|---|---|
| **Claude** (Anthropic), en mode **Cowork** | Assistant principal : conception, code, revue, documentation |
| **Pont vers mon PC** (MCP « remote devices ») | Claude lit les fichiers du projet sur mon ordinateur et y écrit **après ma validation** ; il ne lance aucune commande de build |
| **Artifact « Design »** | Maquette interactive des écrans (planches) avant de coder l'interface |
| **Mémoire de Claude** | Garde mes préférences de travail d'une session à l'autre (voir « Méthode ») |

## Ce qui a guidé l'IA

Concrètement, chaque changement suivait ce cycle :
1. l'IA explique **ce qu'elle va faire et pourquoi** ;
2. elle montre **le code exact** du fichier ou de la modification ;
3. je fais une review et j'accepte si ça me paraît correct et que ça fait ce qui est demandé (ou je demande un changement) ;
4. elle écrit le fichier ;
5. **je** lance les commandes (`tsc`, tests, build) et je lui renvoie les erreurs éventuelles.

## Ce que l'IA a mal fait, et comment je l'ai repéré

| Erreur de l'IA | Comment je l'ai vu | Correction |
|---|---|---|
| Suppression de lignes trop large dans `accueil.tsx` (balises orphelines) | Erreur de syntaxe au build Metro | Lignes en trop retirées |
| Tests de composant écrits pour l'ancienne API de Testing Library (`render` synchrone) | `npm test` : « render function has not been called » | `async` / `await` (Testing Library v14) |
| Vérification « localisation activée » trop stricte | Message « Active ta localisation » alors qu'elle l'était | Tentative du GPS d'abord, message seulement en cas d'échec |
| Bloc « En attente d'envoi » visible seulement pour les signaleurs | Ma question « l'accueil c'est où ? » | Composant partagé affiché pour les 3 rôles |
| Champs `latitude` absents en base après une migration | Erreur « Could not find the 'latitude' column » | Script complémentaire `05b` (`if not exists`) |
| Recherche GPS qui pouvait bloquer sans fin | L'app restait sur « Recherche de la position… » | Délais de 8 s et 15 s, puis message clair |

**Leçon** : l'IA écrit vite du code plausible, mais **seuls mes tests sur le vrai téléphone et la lecture des erreurs** ont permis de valider. Aucune modification n'a été gardée sans être compilée et essayée.

## Ce que j'ai décidé moi-même
- Le **périmètre** et l'ordre des fonctionnalités (registre et alertes avant la carte, notifications dans l'app avant Firebase).
- Les **choix d'interface** : nom de l'app, logo « GMAO. », onglet « Mes signalements », filtres de carte opaques, saisie exacte de l'étage.
- Le passage d'une carte centrée sur un site fixe à **ma vraie position** pour tester en conditions réelles.
- Le niveau des tests (simples) et du test des règles d'accès (version courte, 4 cas).

## Ce que l'IA n'a pas fait
- Elle n'a **lancé aucune commande** de build, de test ou de Git : je les ai toutes exécutées.
- Elle n'a **jamais eu accès aux clés secrètes** : `.env.local` reste sur mon poste, la clé `service_role` est dans Supabase.
- Elle n'a **rien écrit sans validation**.
