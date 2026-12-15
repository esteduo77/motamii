import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Blocks, Braces, Cloud, Code2, Download, Eye, FilePlus2, FlaskConical, Gamepad2,
  Globe2, HardDrive, Layers3, MousePointer2, Play, Plus, Rocket,
  Settings2, Smartphone, Sparkles, Trash2, Type, WandSparkles, History,
  X, Zap, Palette, Circle, Square, Star, Eraser, Move, Upload, Download as DownloadIcon, Pause,
  Volume2, VolumeX, Music, Image as ImageIcon, Maximize2, EyeOff, Video, ShieldCheck
} from "lucide-react";
import "./style.css";
import { generateWebProject } from "./engine/blockEngine.js";
import { generateGameProject } from "./engine/gameRuntime.js";
import { convertEditorBlocks, getEditorEventHandlers, runEditorProject } from "./engine/editorRuntime.js";
import { createPlaybackClock, runBlocks, stepPhysicsWorld } from "./engine/blockRuntime.js";
import { findBlock as findBlockInTree, moveBlock, moveBlockToChain, moveBlockWithinChain, insertBlockRelativeToChain, insertBlockIntoSlot, moveConnectedStackToTarget, insertBlockRelativeToTarget } from "./engine/blockTree.js";
import { estimateProjectCosts, getCostServiceCatalog } from "./engine/costEstimator.js";
import { getHorizontalSpeed, isJumpKey } from "./engine/gameControls.js";
import { validateApiConnection, testPublicApiRequest } from "./engine/apiConnections.js";
import { getCameraOffset, getParallaxLayers, getParallaxOffset } from "./engine/gameCamera.js";
import { parseLevelProject, serializeLevelProject } from "./engine/levelSerializer.js";
import { renderDataViewHtml } from "./engine/dataViews.js";
import { parseFormFields } from "./engine/formBuilder.js";
import { validateAuthConfig, getAuthProviderCatalog } from "./engine/authConfig.js";
import { createSupabaseAuthClient } from "./engine/authRuntime.js";
import { saveProjectToMotamii, listMotamiiProjects, downloadMotamiiProject } from "./lib/motamiiStorage.js";
import { supabase } from "./lib/supabase.js";
import { getTimelinePreviewState } from "./engine/timelinePreview.js";
import { createSpriteScriptManager } from "./engine/spriteScriptManager.js";

const catalog = [
  { group: "Structure", color: "purple", items: [
    ["heading", "Titre", "Ajouter un titre", Type],
    ["text", "Texte", "Afficher un paragraphe", Type],
    ["button", "Bouton", "Créer un bouton interactif", MousePointer2],
    ["image", "Image", "Ajouter une image", Layers3],
    ["section", "Section", "Créer une section", Layers3],
  ]},
  { group: "Événements", color: "yellow", items: [
    ["click", "Au clic", "Quand un bouton est cliqué", Zap],
    ["load", "Au chargement", "Quand la page démarre", Play],
    ["event-key-down", "Touche enfoncée", "Quand une touche est pressée dans l’aperçu", Zap],
    ["event-scene-enter", "À l’entrée de l’arrière-plan", "Quand cet arrière-plan devient actif, y compris au retour", Layers3],
    ["event-sprite-enter", "À l’activation du sprite", "Quand ce sprite devient actif dans sa scène", Layers3],
    ["event-key-up", "Touche relâchée", "Quand une touche est relâchée", Zap],
    ["event-click", "Clic dans l’aperçu", "Quand un élément de l’aperçu est cliqué", MousePointer2],
    ["event-double-click", "Double-clic", "Quand un élément de l’aperçu est double-cliqué", MousePointer2],
    ["event-pointer-down", "Appui tactile / souris", "Quand le pointeur est pressé", MousePointer2],
    ["event-pointer-up", "Relâchement tactile / souris", "Quand le pointeur est relâché", MousePointer2],
  ]},
  { group: "Logique & variables", color: "blue", items: [
    ["variable", "Créer une variable", "Initialiser une variable", Braces],
    ["change-variable", "Modifier une variable", "Ajouter ou retirer une valeur", Braces],
    ["condition", "Si / sinon", "Exécuter des blocs selon une condition", Code2],
    ["repeat", "Répéter", "Répéter des blocs un nombre de fois", Code2],
    ["wait", "Attendre", "Mettre en pause", Play],
  ]},
  { group: "Données", color: "green", items: [
    ["list-create", "Créer une liste", "Initialiser une liste vide", Layers3],
    ["list-add", "Ajouter à une liste", "Ajouter un élément à la fin", Layers3],
    ["list-remove", "Retirer d’une liste", "Retirer un élément par son index (à partir de 0)", Layers3],
    ["local-save", "Sauvegarder localement", "Stocker une valeur sur cet appareil", HardDrive],
    ["local-read", "Lire le stockage local", "Récupérer une valeur enregistrée", HardDrive],
    ["cloud-variable", "Enregistrer une variable cloud", "Écrire une valeur dans Supabase", Cloud],
    ["cloud-save", "Écrire dans le cloud", "Enregistrer ou remplacer une valeur distante", Cloud],
    ["cloud-read", "Lire une variable cloud", "Récupérer une valeur enregistrée dans Supabase", Cloud],
    ["cloud-delete", "Supprimer une variable cloud", "Effacer une valeur distante de cette application", Cloud],
    ["data-table", "Tableau de données", "Afficher une liste sous forme de tableau", Layers3],
    ["data-cards", "Cartes de données", "Afficher une liste sous forme de fiches", Layers3],
    ["form-view", "Formulaire", "Créer un formulaire avec champs et validation", FilePlus2],
  ]},
  { group: "Comptes & authentification", color: "green", items: [
    ["auth-sign-up", "Créer un compte", "Inscrire un utilisateur avec Supabase Auth", ShieldCheck],
    ["auth-sign-in", "Connecter un utilisateur", "Ouvrir une session Supabase Auth", ShieldCheck],
    ["auth-sign-out", "Déconnecter", "Fermer la session utilisateur", ShieldCheck],
    ["auth-get-profile", "Lire le profil connecté", "Récupérer le profil de la session active", ShieldCheck],
    ["auth-update-profile", "Modifier le profil", "Changer le nom affiché et l’URL de l’avatar", ShieldCheck],
    ["auth-update-email", "Changer l’adresse e-mail", "Demander le changement et confirmer la nouvelle adresse", ShieldCheck],
    ["auth-reset-password", "Réinitialiser le mot de passe", "Envoyer un e-mail de récupération", ShieldCheck],
    ["auth-resend-verification", "Renvoyer la vérification e-mail", "Renvoyer le lien de confirmation", ShieldCheck],
    ["auth-require-user", "Protéger une page", "Exécuter des blocs selon la connexion utilisateur", ShieldCheck],
  ]},
  { group: "IA & assistants", color: "purple", items: [
    ["ai-generate", "Demander à l’IA", "Envoyer une consigne à un service IA et enregistrer sa réponse", Sparkles],
    ["ai-summarize", "Résumer un texte avec l’IA", "Créer un résumé fidèle avec un service IA configuré", Sparkles],
  ]},
  { group: "Texte & clavier", color: "yellow", items: [
    ["text-input", "Saisir du texte", "Demander une saisie au clavier", Type],
    ["generate-phone-number", "Générer un numéro fictif", "Créer un numéro de test non joignable", Type],
    ["validate-email", "Vérifier une adresse e-mail", "Contrôler le format d’une adresse avant inscription", ShieldCheck],
    ["generate-email-address", "Créer une adresse e-mail fictive", "Générer une adresse de test non distribuable", Type],
    ["media-input", "Importer un média", "Lire une image, un son ou une vidéo depuis cet appareil", Upload],
    ["text-concat", "Assembler du texte", "Concaténer deux valeurs", Type],
    ["text-length", "Longueur du texte", "Compter les caractères", Type],
    ["text-replace", "Remplacer du texte", "Remplacer une partie d'une chaîne", Type],
    ["text-split", "Découper du texte", "Créer une liste à partir d'un séparateur", Type],
  ]},
  { group: "Web & jeux", color: "pink", items: [
    ["navigate", "Ouvrir une page", "Naviguer vers une URL", Globe2],
    ["game-score", "Score du jeu", "Gérer un score", Gamepad2],
    ["room-create", "Créer un salon", "Créer un salon et générer un code d’invitation", Gamepad2],
    ["room-join", "Rejoindre un salon", "Rejoindre avec un code d’invitation", Gamepad2],
    ["room-leave", "Quitter un salon", "Quitter le salon actuel ou le fermer si tu en es propriétaire", Gamepad2],
    ["room-get-players", "Lire les joueurs", "Récupérer la liste des participants du salon", Gamepad2],
    ["room-send-event", "Envoyer un événement", "Envoyer des données aux joueurs du salon", Gamepad2],
    ["room-sync-state", "Synchroniser l’état du jeu", "Partager positions, scores et niveau avec les joueurs", Gamepad2],
    ["room-listen", "Écouter le salon", "Recevoir les événements et les changements de joueurs en direct", Gamepad2],
    ["multiplayer", "Multijoueur", "Ancien bloc — à remplacer par les blocs de salon", Gamepad2],
    ["api-request", "Requête API HTTP", "Appeler une API et stocker sa réponse", Code2],
    ["api-json-value", "Lire une valeur JSON", "Extraire un champ ou un élément par son chemin", Braces],
    ["api-json-keys", "Lister les clés JSON", "Récupérer les noms des propriétés d’un objet dans une liste", Layers3],
    ["api-json-to-list", "Convertir un tableau JSON", "Copier les éléments d’un tableau JSON dans une liste Motamii", Layers3],
    ["api-json-stringify", "Formater du JSON en texte", "Transformer un objet ou une valeur en texte JSON", Braces],
    ["api-json-display", "Afficher une donnée JSON", "Afficher une valeur ou un objet dans le résultat d’exécution", Eye],
    ["scroll-page", "Faire défiler la page", "Aller en haut, en bas ou à une position", MousePointer2],
    ["scroll-to-element", "Défiler vers un élément", "Faire apparaître un élément HTML", MousePointer2],
    ["open-url", "Ouvrir une URL", "Ouvrir un lien dans un onglet", Globe2],
    ["navigate-url", "Rediriger la page", "Changer la page actuelle", Globe2],
    ["get-current-url", "Lire l’URL actuelle", "Stocker l’adresse de la page", Code2],
    ["get-url-parameter", "Lire un paramètre URL", "Récupérer une valeur après ?", Braces],
    ["create-link", "Créer un lien", "Ajouter un lien cliquable à la page", Globe2],
  ]},
  { group: "Images & apparences", color: "blue", items: [
    ["set-sprite-image", "Définir l’image", "Importer ou afficher une image sur un sprite", ImageIcon],
    ["set-sprite-size", "Redimensionner l’image", "Régler sa largeur et sa hauteur", Maximize2],
    ["show-sprite", "Afficher un objet", "Rendre visible un sprite", Eye],
    ["hide-sprite", "Masquer un objet", "Cacher un sprite sans le supprimer", EyeOff],
  ]},
  { group: "Vidéo", color: "pink", items: [
    ["video-play", "Lire une vidéo", "Afficher et lire une vidéo", Video],
    ["video-pause", "Mettre en pause", "Suspendre une vidéo", Pause],
    ["video-resume", "Reprendre la vidéo", "Continuer la lecture", Play],
    ["video-stop", "Arrêter la vidéo", "Revenir au début", Square],
    ["video-volume", "Volume vidéo", "Régler le volume de la vidéo", Volume2],
  ]},
  { group: "Audio", color: "yellow", items: [
    ["audio-play", "Jouer un son", "Lire un effet sonore", Volume2],
    ["audio-stop", "Arrêter un son", "Arrêter un effet sonore précis ou tous les sons", VolumeX],
    ["audio-volume", "Régler le volume", "Modifier le volume d’un son ou de la musique", Volume2],
    ["music-play", "Jouer une musique", "Lancer une musique de fond en boucle", Music],
    ["music-stop", "Arrêter la musique", "Arrêter la musique de fond", VolumeX],
  ]},
  { group: "Mouvement & interaction", color: "pink", items: [
    ["sprite-create", "Créer un objet", "Ajouter un objet mobile à l’aperçu", Gamepad2],
    ["sprite-clone", "Cloner un objet", "Créer une copie d’un objet existant", Layers3],
    ["sprite-delete", "Supprimer un objet", "Retirer un objet de la scène", Trash2],
    ["set-sprite-scene", "Déplacer vers une scène", "Changer la scène à laquelle appartient un objet", Layers3],
    ["move-sprite", "Déplacer un objet", "Avancer selon sa direction", Gamepad2],
    ["set-sprite-position", "Définir la position", "Placer un objet avec X et Y", MousePointer2],
    ["turn-sprite", "Tourner un objet", "Faire pivoter un objet", Gamepad2],
    ["set-sprite-direction", "Définir la direction", "Orienter un objet en degrés", Gamepad2],
    ["set-sprite-costume", "Choisir un costume", "Afficher un costume précis", Palette],
    ["next-sprite-costume", "Costume suivant", "Passer au costume suivant", Palette],
    ["animate-sprite", "Animer un objet", "Jouer les costumes en boucle", Play],
    ["tween-sprite", "Déplacer en douceur", "Animer position, taille et rotation avec interpolation", Move],
    ["scene-create", "Créer une scène", "Ajouter un nouveau décor", Layers3],
    ["scene-switch", "Changer de scène", "Activer une scène par son nom", Layers3],
    ["scene-set-background", "Arrière-plan de scène", "Modifier le décor actif", Palette],
    ["if-sprite-touching", "Si deux objets se touchent", "Détecter une collision entre deux objets", Gamepad2],
    ["keep-sprite-in-bounds", "Garder dans le terrain", "Empêcher un objet de sortir de la zone", Gamepad2],
    ["enable-sprite-physics", "Activer la physique", "Définir gravité, vitesse et rebond", Gamepad2],
    ["physics-step", "Avancer la physique", "Simuler un pas de temps et les collisions aux bords", Play],
    ["jump-sprite", "Faire sauter un objet", "Donner une impulsion verticale si au sol", Gamepad2],
    ["platform-create", "Créer une plateforme", "Ajouter un sol traversable par-dessous", Square],
    ["if-sprite-grounded", "Si l’objet est au sol", "Tester le contact avec une plateforme ou le sol", Gamepad2],
    ["set-sprite-horizontal-speed", "Régler la vitesse horizontale", "Déplacer le personnage à gauche ou à droite", Gamepad2],
  ]},
];

const templates = {
  heading: { label: "Titre", value: "Bienvenue sur mon site", tag: "h1" },
  text: { label: "Texte", value: "Crée quelque chose d'extraordinaire avec Motamii Studio.", tag: "p" },
  button: { label: "Bouton", value: "Clique ici", action: "Afficher un message", tag: "button" },
  image: { label: "Image", value: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=900", alt: "Illustration" },
  section: { label: "Section", value: "Ma nouvelle section" },
  click: { label: "Au clic", value: "mon-bouton", action: "Afficher un message" },
  load: { label: "Au chargement", value: "Bienvenue !" },
  "event-key-down": { label: "Touche enfoncée", key: "Enter", body: [] },
  "event-scene-enter": { label: "À l’entrée de l’arrière-plan", body: [] },
  "event-sprite-enter": { label: "À l’activation du sprite", spriteName: "", body: [] },
  "event-key-up": { label: "Touche relâchée", key: "Enter", body: [] },
  "event-click": { label: "Clic dans l’aperçu", body: [] },
  "event-double-click": { label: "Double-clic", body: [] },
  "event-pointer-down": { label: "Appui tactile / souris", body: [] },
  "event-pointer-up": { label: "Relâchement tactile / souris", body: [] },
  "sprite-create": { label: "Créer un objet", name: "joueur", appearance: "⭐", x: "80", y: "80", radius: "20" },
  "sprite-clone": { label: "Cloner un objet", name: "joueur", cloneName: "joueur-copie", offsetX: "24", offsetY: "24" },
  "sprite-delete": { label: "Supprimer un objet", name: "joueur" },
  "set-sprite-scene": { label: "Déplacer vers une scène", name: "joueur", sceneId: "scene-2" },
  "set-sprite-image": { label: "Définir l’image", name: "joueur", src: "assets/image.png" },
  "set-sprite-size": { label: "Redimensionner l’image", name: "joueur", width: "96", height: "96" },
  "show-sprite": { label: "Afficher un objet", name: "joueur" },
  "hide-sprite": { label: "Masquer un objet", name: "joueur" },
  "audio-play": { label: "Jouer un son", name: "clic", src: "assets/clic.mp3", volume: "1", loop: false },
  "audio-stop": { label: "Arrêter un son", name: "clic" },
  "audio-volume": { label: "Régler le volume", channel: "sound", name: "clic", volume: "0.7" },
  "music-play": { label: "Jouer une musique", src: "assets/musique.mp3", volume: "0.5" },
  "music-stop": { label: "Arrêter la musique" },
  "video-play": { label: "Lire une vidéo", name: "video", src: "assets/video.mp4", volume: "1", loop: false, controls: true, timelineStartMs: 0, timelineDurationMs: 3000 },
  "video-pause": { label: "Mettre en pause", name: "video" },
  "video-resume": { label: "Reprendre la vidéo", name: "video" },
  "video-stop": { label: "Arrêter la vidéo", name: "video" },
  "video-volume": { label: "Volume vidéo", name: "video", volume: "0.7" },
  "move-sprite": { label: "Déplacer un objet", name: "joueur", distance: "20" },
  "set-sprite-position": { label: "Définir la position", name: "joueur", x: "100", y: "100" },
  "turn-sprite": { label: "Tourner un objet", name: "joueur", degrees: "15" },
  "set-sprite-direction": { label: "Définir la direction", name: "joueur", degrees: "90" },
  "set-sprite-costume": { label: "Choisir un costume", name: "joueur", index: "0" },
  "next-sprite-costume": { label: "Costume suivant", name: "joueur" },
  "animate-sprite": { label: "Animer un objet", name: "joueur", duration: "120", loops: "3" },
  "tween-sprite": { label: "Séquence d’animation", name: "joueur", keyframes: [{ x: "240", y: "140", duration: "600", easing: "ease-out" }, { x: "120", y: "220", degrees: "180", duration: "450", easing: "ease-in-out" }] },
  "scene-create": { label: "Créer une scène", name: "Niveau 2", background: "#dceeff" },
  "scene-switch": { label: "Changer de scène", name: "Scène 1" },
  "scene-set-background": { label: "Arrière-plan de scène", background: "#ffffff" },
  "if-sprite-touching": { label: "Si deux objets se touchent", name: "joueur", other: "ennemi", then: [], else: [] },
  "keep-sprite-in-bounds": { label: "Garder dans le terrain", name: "joueur", minX: "0", maxX: "600", minY: "0", maxY: "400" },
  "enable-sprite-physics": { label: "Activer la physique", name: "joueur", vx: "0", vy: "0", gravity: "900", bounce: "0.5" },
  "physics-step": { label: "Avancer la physique", name: "joueur", deltaMs: "16.67", minX: "0", maxX: "600", minY: "0", maxY: "400" },
  "jump-sprite": { label: "Faire sauter un objet", name: "joueur", force: "420" },
  "platform-create": { label: "Créer une plateforme", name: "sol-principal", x: "40", y: "320", width: "520", height: "18" },
  "if-sprite-grounded": { label: "Si l’objet est au sol", name: "joueur", then: [], else: [] },
  "set-sprite-horizontal-speed": { label: "Régler la vitesse horizontale", name: "joueur", speed: "180" },
  variable: { label: "Créer une variable", value: "score", initial: "0" },
  "change-variable": { label: "Modifier une variable", value: "score", amount: "1" },
  "list-create": { label: "Créer une liste", value: "inventaire" },
  "list-add": { label: "Ajouter à une liste", value: "inventaire", item: "objet" },
  "list-remove": { label: "Retirer d’une liste", value: "inventaire", index: "0" },
  "data-table": { label: "Tableau de données", value: "utilisateurs", sourceList: "utilisateurs", title: "Utilisateurs", fields: "name=Nom,email=E-mail", emptyMessage: "Aucun utilisateur." },
  "data-cards": { label: "Cartes de données", value: "produits", sourceList: "produits", title: "Catalogue", fields: "price=Prix,category=Catégorie", titleField: "name", descriptionField: "description", imageField: "image", emptyMessage: "Aucun produit." },
  "form-view": { label: "Formulaire", title: "Formulaire de contact", fields: "name|Nom|text|true|Votre nom\\nemail|E-mail|email|true|vous@exemple.fr\\nmessage|Message|textarea|true|Votre message", submitLabel: "Envoyer", successMessage: "Merci, votre message a bien été envoyé." },
  condition: { label: "Si / sinon", value: "score > 0", then: [], else: [] },
  repeat: { label: "Répéter", value: "3", body: [] },
  wait: { label: "Attendre", value: "1" },
  "ai-generate": { label: "Demander à l’IA", endpoint: "https://motamii.vercel.app/api/ai", prompt: "Propose trois idées de niveaux pour un jeu de plateforme.", systemPrompt: "Tu es un assistant créatif et bienveillant.", model: "default", temperature: "0.7", responseVariable: "aiResponse", statusVariable: "aiStatus", errorVariable: "aiError" },
  "ai-summarize": { label: "Résumer un texte avec l’IA", endpoint: "https://motamii.vercel.app/api/ai", prompt: "$texte", systemPrompt: "Résume fidèlement le texte fourni en conservant les informations essentielles. Réponds dans la même langue.", model: "default", temperature: "0.3", responseVariable: "resume", statusVariable: "aiStatus", errorVariable: "aiError" },
  "text-input": { label: "Saisir du texte", value: "pseudo", prompt: "Quel est ton pseudo ?", inputKind: "text" },
  "generate-phone-number": { label: "Générer un numéro fictif", value: "phoneNumber" },
  "generate-email-address": { label: "Créer une adresse e-mail fictive", value: "testEmail", prefix: "utilisateur" },
  "validate-email": { label: "Vérifier une adresse e-mail", value: "emailIsValid", address: "$email" },
  "media-input": { label: "Importer un média", value: "media", mediaKind: "all" },
  "text-concat": { label: "Assembler du texte", value: "message", first: "Bonjour ", second: "$pseudo" },
  "text-length": { label: "Longueur du texte", value: "taille", source: "$message" },
  "text-replace": { label: "Remplacer du texte", value: "messageModifie", source: "$message", search: "Bonjour", replacement: "Salut" },
  "text-split": { label: "Découper du texte", value: "mots", source: "pomme,poire,banane", separator: "," },
  "local-save": { label: "Sauvegarder localement", value: "pseudo", initial: "Visiteur" },
  "local-read": { label: "Lire le stockage local", value: "pseudo" },
  "cloud-variable": { label: "Enregistrer une variable cloud", appId: "mon-application", key: "meilleur-score", data: "0", statusVariable: "cloudStatus" },
  "cloud-save": { label: "Écrire dans le cloud", appId: "mon-application", key: "profil", data: "$profile", statusVariable: "cloudStatus" },
  "cloud-read": { label: "Lire une variable cloud", appId: "mon-application", key: "meilleur-score", targetVariable: "cloudValue", statusVariable: "cloudStatus" },
  "cloud-delete": { label: "Supprimer une variable cloud", appId: "mon-application", key: "meilleur-score", statusVariable: "cloudStatus" },
  navigate: { label: "Ouvrir une page", value: "https://example.com" },
  "game-score": { label: "Score du jeu", value: "10" },
  multiplayer: { label: "Multijoueur", value: "salon-principal" },
  "room-create": { label: "Créer un salon", appId: "mon-application", roomName: "Salon de jeu", maxPlayers: "8", roomVariable: "gameRoom", codeVariable: "roomCode", statusVariable: "roomStatus" },
  "room-join": { label: "Rejoindre un salon", roomCode: "$codeInvitation", roomVariable: "gameRoom", statusVariable: "roomStatus" },
  "room-leave": { label: "Quitter un salon", roomId: "$gameRoom", statusVariable: "roomStatus" },
  "room-get-players": { label: "Lire les joueurs", roomId: "$gameRoom", playersVariable: "roomPlayers", statusVariable: "roomStatus" },
  "room-send-event": { label: "Envoyer un événement", roomId: "$gameRoom", eventName: "score-updated", payload: "{}", statusVariable: "roomStatus" },
  "room-sync-state": { label: "Synchroniser l’état du jeu", roomId: "$gameRoom", state: "$gameState", intervalMs: 100, statusVariable: "roomStatus" },
  "room-listen": { label: "Écouter le salon", roomId: "$gameRoom", eventVariable: "lastRoomEvent", playersVariable: "roomPlayers", presenceVariable: "roomPresence", stateVariable: "remoteGameState", statusVariable: "roomStatus" },
  api: { label: "Appeler une API", value: "https://api.example.com" },
  "api-request": { label: "Requête API HTTP", connectionName: "", url: "https://jsonplaceholder.typicode.com/todos/1", method: "GET", headers: "{}", body: "", responseVariable: "apiResponse", statusVariable: "apiStatus", errorVariable: "apiError" },
  "api-json-value": { label: "Lire une valeur JSON", sourceVariable: "apiResponse", path: "title", targetVariable: "apiTitle" },
  "api-json-keys": { label: "Lister les clés JSON", sourceVariable: "apiResponse", path: "", targetList: "apiKeys" },
  "api-json-to-list": { label: "Convertir un tableau JSON", sourceVariable: "apiResponse", path: "items", targetList: "apiItems" },
  "api-json-stringify": { label: "Formater du JSON en texte", sourceVariable: "apiResponse", path: "", targetVariable: "apiJsonText" },
  "api-json-display": { label: "Afficher une donnée JSON", sourceVariable: "apiResponse", path: "" },
  "auth-sign-up": { label: "Créer un compte", email: "$email", password: "$password", userVariable: "authUser", statusVariable: "authStatus" },
  "auth-sign-in": { label: "Connecter un utilisateur", email: "$email", password: "$password", userVariable: "authUser", statusVariable: "authStatus" },
  "auth-sign-out": { label: "Déconnecter", statusVariable: "authStatus" },
  "auth-get-profile": { label: "Lire le profil connecté", userVariable: "authUser", statusVariable: "authStatus" },
  "auth-update-profile": { label: "Modifier le profil", displayName: "$displayName", avatarUrl: "$avatarUrl", statusVariable: "authStatus" },
  "auth-reset-password": { label: "Réinitialiser le mot de passe", email: "$email", statusVariable: "authStatus" },
  "auth-resend-verification": { label: "Renvoyer la vérification e-mail", email: "$email", statusVariable: "authStatus" },
  "auth-require-user": { label: "Protéger une page", userVariable: "authUser", then: [], else: [] },
  "scroll-page": { label: "Faire défiler la page", destination: "top", y: "0", behavior: "smooth" },
  "scroll-to-element": { label: "Défiler vers un élément", elementId: "contact", behavior: "smooth", align: "start" },
  "open-url": { label: "Ouvrir une URL", url: "https://example.com", target: "blank" },
  "navigate-url": { label: "Rediriger la page", url: "https://example.com" },
  "get-current-url": { label: "Lire l’URL actuelle", targetVariable: "currentUrl" },
  "get-url-parameter": { label: "Lire un paramètre URL", parameter: "id", targetVariable: "urlId" },
  "create-link": { label: "Créer un lien", url: "https://example.com", text: "Visiter le site", target: "blank" },
};

const initialBlocks = [
  { id: 1, type: "heading", ...templates.heading },
  { id: 2, type: "text", ...templates.text },
  { id: 3, type: "button", ...templates.button },
];

function makeBlock(type) {
  return { id: Date.now() + Math.random(), type, ...templates[type] };
}

function escapeSvg(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char]));
}
function spriteShapeSvg(shape) {
  if (shape.type === "circle") return '<circle cx="' + shape.x + '" cy="' + shape.y + '" r="' + shape.size / 2 + '" fill="' + escapeSvg(shape.color) + '"/>';
  if (shape.type === "rect") return '<rect x="' + (shape.x-shape.size/2) + '" y="' + (shape.y-shape.size/2) + '" width="' + shape.size + '" height="' + shape.size + '" rx="5" fill="' + escapeSvg(shape.color) + '"/>';
  if (shape.type === "star") { const points = Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5;const r=i%2?shape.size*.22:shape.size*.5;return (shape.x+Math.cos(a)*r)+","+(shape.y+Math.sin(a)*r)}).join(" "); return '<polygon points="' + points + '" fill="' + escapeSvg(shape.color) + '"/>'; }
  if (shape.type === "image") return '<image href="' + escapeSvg(shape.src) + '" x="' + (shape.x-shape.size/2) + '" y="' + (shape.y-shape.size/2) + '" width="' + shape.size + '" height="' + shape.size + '" preserveAspectRatio="xMidYMid meet"/>';
  return '<text x="' + shape.x + '" y="' + shape.y + '" text-anchor="middle" dominant-baseline="middle" font-size="' + shape.size + '">' + escapeSvg(shape.emoji) + '</text>';
}
function buildCostumeSvg(shapes) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220" viewBox="0 0 300 220">' + (shapes || []).map(spriteShapeSvg).join("") + '</svg>';
}

function formatBlocksAsCode(items, depth = 0) {
  const pad = "  ".repeat(depth);
  const lines = [];
  for (const block of items || []) {
    const label = String(block.label || block.type || "Bloc").trim();
    const value = block.value == null || block.value === "" ? "" : " " + String(block.value);
    if (block.type === "condition" || block.type === "auth-require-user" || block.type.startsWith("if-")) {
      lines.push(pad + "si (" + (block.condition || block.value || label) + ") {");
      lines.push(...formatBlocksAsCode(block.then || [], depth + 1));
      if ((block.else || []).length) {
        lines.push(pad + "} sinon {");
        lines.push(...formatBlocksAsCode(block.else, depth + 1));
      }
      lines.push(pad + "}");
    } else if (block.type === "repeat") {
      lines.push(pad + "répéter (" + (block.value ?? 3) + ") {");
      lines.push(...formatBlocksAsCode(block.body || [], depth + 1));
      lines.push(pad + "}");
    } else if (block.type.startsWith("event-") || ["click", "load"].includes(block.type)) {
      lines.push(pad + "// " + label);
      lines.push(...formatBlocksAsCode(block.body || [], depth));
    } else {
      const details = [block.value, block.action].filter((part) => part != null && String(part).trim() !== "").map(String).join(" → ");
      lines.push(pad + label + (details ? " : " + details : ""));
      for (const slot of ["then", "else", "body"]) {
        if ((block[slot] || []).length) {
          lines.push(pad + "  " + slot.toUpperCase() + " {");
          lines.push(...formatBlocksAsCode(block[slot], depth + 2));
          lines.push(pad + "  }");
        }
      }
    }
  }
  return lines;
}
const tutorialSteps = [
  { title: "Découvre la bibliothèque", text: "Choisis une catégorie, puis repère le bloc dont tu as besoin.", blocks: ["Événements", "Au chargement", "Quand la page démarre"], focus: 0 },
  { title: "Ajoute un bloc", text: "Clique sur un bloc ou fais-le glisser dans l’espace de programmation.", blocks: ["Au chargement", "Afficher un texte", "Bienvenue !"], focus: 1 },
  { title: "Assemble ton programme", text: "Place les blocs les uns sous les autres pour créer une suite d’instructions.", blocks: ["Au chargement", "Définir le score à 0", "Afficher « Prêt ! »"], focus: 2 },
  { title: "Ajoute de la logique", text: "Utilise les conditions et les répétitions pour rendre ton projet interactif.", blocks: ["Quand on clique", "Si score > 10", "Alors : niveau suivant"], focus: 1 },
  { title: "Lance ton projet", text: "Ouvre l’aperçu et lance l’exécution pour voir le résultat de tes blocs.", blocks: ["Ton programme est prêt", "▶ Exécuter", "Observe le résultat"], focus: 1 },
];

function BlockTutorial() {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || !open) return undefined;
    const timer = window.setInterval(() => setStep((current) => (current + 1) % tutorialSteps.length), 3000);
    return () => window.clearInterval(timer);
  }, [playing, open]);
  const current = tutorialSteps[step];
  return (
    <section className={open ? "block-tutorial is-open" : "block-tutorial"} aria-label="Tutoriel de prise en main">
      <div className="block-tutorial-intro">
        <span className="block-tutorial-icon"><Play size={18}/></span>
        <div className="block-tutorial-heading"><strong>Bien démarrer avec Motamii</strong><small>Un mini-tutoriel animé pour apprendre à utiliser les blocs.</small></div>
        <button className="tutorial-toggle" type="button" onClick={() => { setOpen((value) => !value); setPlaying(false); }}>{open ? "Masquer le tutoriel" : "Voir le tutoriel"} <span>{open ? "−" : "＋"}</span></button>
      </div>
      {open && <div className="block-tutorial-content">
        <div className="tutorial-demo" aria-live="polite">
          <div className="tutorial-demo-top"><span><i/> Bibliothèque</span><span>Espace de programmation</span></div>
          <div className="tutorial-demo-columns">
            <div className="tutorial-demo-library"><small>ÉVÉNEMENTS</small><div className={step === 0 ? "tutorial-demo-block highlighted" : "tutorial-demo-block"}>⚡ Au chargement</div><div className="tutorial-demo-block muted">⌨ Touche enfoncée</div><div className="tutorial-demo-block muted">🖱 Au clic</div></div>
            <div className="tutorial-demo-workspace">
              {current.blocks.map((block, index) => <div key={block + index} className={index === current.focus ? "tutorial-demo-block active" : "tutorial-demo-block"} style={{ animationDelay: (index * 110) + "ms" }}>{block}</div>)}
              <span className="tutorial-demo-cursor"><MousePointer2 size={17}/></span>
            </div>
          </div>
        </div>
        <div className="tutorial-explanation"><div><span className="tutorial-step-count">ÉTAPE {step + 1} / {tutorialSteps.length}</span><h3>{current.title}</h3><p>{current.text}</p><div className="tutorial-progress" role="progressbar" aria-valuemin={1} aria-valuemax={tutorialSteps.length} aria-valuenow={step + 1}><span style={{ width: (((step + 1) / tutorialSteps.length) * 100) + "%" }}/></div></div>
          <div className="tutorial-controls"><button type="button" onClick={() => { setPlaying(false); setStep((value) => (value + tutorialSteps.length - 1) % tutorialSteps.length); }} aria-label="Étape précédente">‹</button><button type="button" className="tutorial-play" onClick={() => setPlaying((value) => !value)}>{playing ? "Ⅱ Pause" : "▶ Lecture"}</button><button type="button" onClick={() => { setPlaying(false); setStep((value) => (value + 1) % tutorialSteps.length); }} aria-label="Étape suivante">›</button></div>
        </div>
      </div>}
    </section>
  );
}

function App() {
  const [accountSession, setAccountSession] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountMode, setAccountMode] = useState("signin");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const [blocks, setBlocks] = useState(initialBlocks);
  const [spriteWorkspaces, setSpriteWorkspaces] = useState({});
  const [activeCodeSprite, setActiveCodeSprite] = useState("__global__");
  const [activeChainId, setActiveChainId] = useState("main");
  const [canvasScale, setCanvasScale] = useState(0.9);
  const [selected, setSelected] = useState(1);
  const [activeGroup, setActiveGroup] = useState("Structure");
  const [tab, setTab] = useState("blocks");
  const [projectName, setProjectName] = useState("Mon premier projet");
  const [device, setDevice] = useState("desktop");
  const [showMobileMovement, setShowMobileMovement] = useState(true);
  const [showMobileJump, setShowMobileJump] = useState(true);
  const [toast, setToast] = useState("");
  const [runMessage, setRunMessage] = useState("");
  const [pendingInput, setPendingInput] = useState(null);
  const [inputValue, setInputValue] = useState("");
  const [mediaPreview, setMediaPreview] = useState(null);
  const inputResolver = useRef(null);
  const runControllerRef = useRef(null);
  const playbackClockRef = useRef(null);
  const checkpointHistoryRef = useRef([]);
  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => setAccountSession(data?.session || null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setAccountSession(session));
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => { checkpointHistoryRef.current = []; }, [blocks]);
  const [executionLog, setExecutionLog] = useState([]);
  const [onlineRoomPlayers, setOnlineRoomPlayers] = useState([]);
  const [remoteRoomSprites, setRemoteRoomSprites] = useState([]);
  const [activeEventHandlers, setActiveEventHandlers] = useState([]);
  const activeEventHandlersRef = useRef([]);
  const [spriteScriptStatuses, setSpriteScriptStatuses] = useState({});
  const spriteScriptRunnerRef = useRef(null);
  const spriteScriptManagerRef = useRef(null);
  if (!spriteScriptManagerRef.current) spriteScriptManagerRef.current = createSpriteScriptManager({
    run: (name, _script, lifecycle) => spriteScriptRunnerRef.current?.(name, lifecycle),
    onChange: ({ spriteName, status }) => setSpriteScriptStatuses((old) => ({ ...old, [spriteName]: status })),
    onError: (name, error) => addExecutionLog("error", "Script · " + name, error.message),
  });
  const activeSceneEntryRef = useRef("scene-1");
  const [previewSprites, setPreviewSprites] = useState({});
  const [previewLists, setPreviewLists] = useState({});
  const [previewPlatforms, setPreviewPlatforms] = useState({});
  const [levelEditMode, setLevelEditMode] = useState(false);
  const [levelTool, setLevelTool] = useState("select");
  const [selectedLevelItem, setSelectedLevelItem] = useState(null);
  const levelDrag = useRef(null);
  const levelFileInput = useRef(null);
  const projectFileInput = useRef(null);
  const blockImageFileInput = useRef(null);
  const blockVideoFileInput = useRef(null);
  const videoPlayersRef = useRef(new Map());
  const audioPlayersRef = useRef(new Map());
  const roomSubscriptionsRef = useRef(new Set());
  useEffect(() => () => {
    for (const unsubscribe of roomSubscriptionsRef.current) { try { unsubscribe(); } catch {} }
    roomSubscriptionsRef.current.clear();
    for (const player of audioPlayersRef.current.values()) player.pause();
    audioPlayersRef.current.clear();
    for (const player of videoPlayersRef.current.values()) { player.pause(); player.remove(); }
    videoPlayersRef.current.clear();
  }, []);
  const platformsRef = useRef(previewPlatforms);
  platformsRef.current = previewPlatforms;
  const [previewScenes, setPreviewScenes] = useState({ "scene-1": { id: "scene-1", name: "Scène 1", background: "#ffffff" } });
  const [activeSceneId, setActiveSceneId] = useState("scene-1");
  const [physicsRunning, setPhysicsRunning] = useState(false);
  useEffect(() => {
    const element = cameraViewportRef.current;
    if (!element) return undefined;
    const updateSize = () => setCameraViewport({ width: element.clientWidth, height: element.clientHeight });
    updateSize();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateSize);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);
  const [controlledSpriteName, setControlledSpriteName] = useState("");
  const [worldSize, setWorldSize] = useState({ width: 2000, height: 1200 });
  const [parallaxPreset, setParallaxPreset] = useState("forest");
  const [cameraViewport, setCameraViewport] = useState({ width: 800, height: 420 });
  const cameraViewportRef = useRef(null);
  const pressedGameKeys = useRef(new Set());
  const [spriteName, setSpriteName] = useState("Nouveau sprite");
  const [spriteColor, setSpriteColor] = useState("#8b70ff");
  const [spriteTool, setSpriteTool] = useState("circle");
  const [spriteCostumes, setSpriteCostumes] = useState([{ id: 1, name: "Costume 1", shapes: [], durationMs: 180 }]);
  const [activeCostume, setActiveCostume] = useState(1);
  const [isCostumePreviewPlaying, setIsCostumePreviewPlaying] = useState(false);
  const [keyframePreviewPlaying, setKeyframePreviewPlaying] = useState(false);
  const [keyframePreviewTime, setKeyframePreviewTime] = useState(0);
  const [globalTimelinePlaying, setGlobalTimelinePlaying] = useState(false);
  const [projectPaused, setProjectPaused] = useState(false);
  const [globalTimelineTime, setGlobalTimelineTime] = useState(0);
  const [selectedTimelineClipIds, setSelectedTimelineClipIds] = useState([]);
  const [globalPlaybackRate, setGlobalPlaybackRate] = useState(1);
  useEffect(() => {
    if (!isCostumePreviewPlaying || spriteCostumes.length < 2) return undefined;
    const index = spriteCostumes.findIndex((costume) => costume.id === activeCostume);
    const frame = spriteCostumes[index >= 0 ? index : 0];
    const duration = Math.min(5000, Math.max(40, Number(frame?.durationMs) || 180));
    const timer = window.setTimeout(() => setActiveCostume(spriteCostumes[(Math.max(0, index) + 1) % spriteCostumes.length]?.id), duration);
    return () => window.clearTimeout(timer);
  }, [isCostumePreviewPlaying, activeCostume, spriteCostumes]);
  const [spriteBackground, setSpriteBackground] = useState("grid");
  const [selectedShapeId, setSelectedShapeId] = useState(null);
  const [spriteToolSize, setSpriteToolSize] = useState(34);
  const shapeDrag = useRef(null);
  const [projectType, setProjectType] = useState("site");
  const [previewMode, setPreviewMode] = useState("scene");
  const [workspaceView, setWorkspaceView] = useState("all");
  const [rightTab, setRightTab] = useState("properties");
  const [costConfig, setCostConfig] = useState({ usage: {}, rates: {} });
  const [apiConnections, setApiConnections] = useState([]);
  const [authDraft, setAuthDraft] = useState({ provider: "supabase", endpoint: "", publicKey: "" });
  const [authConfig, setAuthConfig] = useState(null);
  const authClientRef = useRef(null);
  const [apiConnectionDraft, setApiConnectionDraft] = useState({ name: "", baseUrl: "", headers: '{"Accept":"application/json"}' });
  const [apiTestDraft, setApiTestDraft] = useState({ url: "https://jsonplaceholder.typicode.com/todos/1", method: "GET", headers: '{"Accept":"application/json"}', body: "" });
  const [apiTestResult, setApiTestResult] = useState(null);
  const [apiTestBusy, setApiTestBusy] = useState(false);
  const costEstimate = useMemo(() => estimateProjectCosts(authConfig ? [...blocks, { type: "auth-sign-in" }] : blocks, { usage: costConfig.usage, rates: costConfig.rates }), [blocks, costConfig, authConfig]);
  useEffect(() => {
    if (!physicsRunning) return undefined;
    let frameId = 0;
    let previousTime = null;
    const animate = (timestamp) => {
      if (previousTime !== null) {
        const deltaMs = Math.min(50, Math.max(1, timestamp - previousTime));
        setPreviewSprites((current) => Object.values(current).some((sprite) =>
          sprite.physics && (sprite.sceneId || "scene-1") === activeSceneId
        ) ? stepPhysicsWorld(current, deltaMs, {}, activeSceneId, Object.values(platformsRef.current)) : current);
      }
      previousTime = timestamp;
      frameId = window.requestAnimationFrame(animate);
    };
    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, [physicsRunning, activeSceneId]);

  const dragId = useRef(null);
  const touchDragTimerRef = useRef(null);
  const timelineResizeRef = useRef(null);
  const timelineTouchDragRef = useRef(null);
  const [dropHint, setDropHint] = useState(null);
  const current = findBlockInTree(blocks, selected);
  const keyframeFrames = current?.type === "tween-sprite" ? (current.keyframes || []) : [];
  const keyframeTotalDuration = useMemo(() => keyframeFrames.reduce((total, frame) => total + Math.min(10000, Math.max(40, Number(frame.duration) || 600)), 0), [keyframeFrames]);
  useEffect(() => {
    if (!keyframePreviewPlaying || keyframeTotalDuration <= 0) return undefined;
    let startTime = null;
    let frameId = 0;
    const tick = (timestamp) => {
      if (startTime === null) startTime = timestamp - keyframePreviewTime;
      const elapsed = Math.min(keyframeTotalDuration, Math.max(0, timestamp - startTime));
      setKeyframePreviewTime(elapsed);
      if (elapsed >= keyframeTotalDuration) setKeyframePreviewPlaying(false);
      else frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [keyframePreviewPlaying, keyframeTotalDuration, current?.id]);
  useEffect(() => {
    setKeyframePreviewPlaying(false);
    setKeyframePreviewTime(0);
  }, [current?.id]);
  const timelineSourceBlocks = useMemo(() => [...Object.entries(spriteWorkspaces).filter(([name]) => name !== activeCodeSprite).flatMap(([, items]) => items || []), ...blocks], [blocks, spriteWorkspaces]);
  const globalTimelineTracks = useMemo(() => {
    const flat = [];
    const visit = (items) => (items || []).forEach((block) => {
      flat.push(block);
      visit(block.then);
      visit(block.else);
      visit(block.body);
    });
    visit(timelineSourceBlocks);
    const tracks = [];
    flat.filter((block) => block.type === "sprite-create" && Array.isArray(block.costumes) && block.costumes.length).forEach((block) => {
      let offset = 0;
      const clips = block.costumes.map((costume, index) => {
        const duration = Math.min(5000, Math.max(40, Number(block.costumeDurations?.[index]) || 180));
        const defaultStart = offset;
        const start = Number.isFinite(Number(block.costumeTimelineStarts?.[index])) ? Math.max(0, Number(block.costumeTimelineStarts[index])) : defaultStart;
        const clip = { id: block.id + "-costume-" + index, label: "Costume " + (index + 1), start, duration, kind: "costume", blockId: block.id, index };
        offset = Math.max(offset, defaultStart + duration);
        return clip;
      });
      tracks.push({ id: "costumes-" + block.id, name: "Costumes · " + (block.name || "Sprite"), kind: "costume", clips });
    });
    flat.filter((block) => block.type === "tween-sprite" && Array.isArray(block.keyframes)).forEach((block) => {
      let offset = 0;
      const clips = block.keyframes.map((frame, index) => {
        const duration = Math.min(10000, Math.max(40, Number(frame.duration) || 600));
        const defaultStart = offset;
        const start = Number.isFinite(Number(frame.timelineStartMs)) ? Math.max(0, Number(frame.timelineStartMs)) : defaultStart;
        const clip = { id: block.id + "-key-" + index, label: "Image " + (index + 1), start, duration, kind: "motion", blockId: block.id, index };
        offset = Math.max(offset, defaultStart + duration);
        return clip;
      });
      tracks.push({ id: "motion-" + block.id, name: "Mouvement · " + (block.name || "Sprite"), kind: "motion", clips });
    });
    const sceneBlocks = flat.filter((block) => ["scene-switch", "scene-create"].includes(block.type));
    if (sceneBlocks.length) {
      let offset = 0;
      const clips = sceneBlocks.map((block, index) => {
        const explicit = Number(block.timelineStartMs);
        const start = block.timelineStartMs !== undefined && Number.isFinite(explicit) ? Math.max(0, explicit) : offset;
        const clip = { id: block.id + "-scene", label: block.name || "Scène " + (index + 1), start, duration: 120, kind: "scene", blockId: block.id };
        offset = Math.max(offset, start + 120);
        return clip;
      });
      tracks.push({ id: "scenes", name: "Changements de scène", kind: "scene", clips });
    }
    const videos = flat.filter((block) => block.type === "video-play");
    if (videos.length) {
      let offset = 0;
      const clips = videos.map((block, index) => {
        const duration = Math.min(600000, Math.max(100, Number(block.timelineDurationMs) || 3000));
        const start = block.timelineStartMs !== undefined && Number.isFinite(Number(block.timelineStartMs)) ? Math.max(0, Number(block.timelineStartMs)) : offset;
        const clip = { id: block.id + "-video", label: block.name || "Vidéo " + (index + 1), start, duration, kind: "video", blockId: block.id };
        offset = Math.max(offset, start + duration);
        return clip;
      });
      tracks.push({ id: "video", name: "Vidéos", kind: "video", clips });
    }
    const sounds = flat.filter((block) => ["audio-play", "music-play"].includes(block.type));
    for (const [type, name] of [["audio-play", "Effets sonores"], ["music-play", "Musique"]]) {
      let offset = 0;
      const clips = sounds.filter((block) => block.type === type).map((block, index) => {
        const duration = Math.min(10000, Math.max(100, Number(block.timelineDurationMs) || 700));
        const defaultStart = offset;
        const start = Number.isFinite(Number(block.timelineStartMs)) ? Math.max(0, Number(block.timelineStartMs)) : defaultStart;
        const clip = { id: block.id + "-audio", label: block.name || (type === "music-play" ? "Musique" : "Son " + (index + 1)), start, duration, kind: "audio", blockId: block.id };
        offset = Math.max(offset, defaultStart + duration);
        return clip;
      });
      if (clips.length) tracks.push({ id: "audio-" + type, name, kind: "audio", clips });
    }
    return tracks;
  }, [timelineSourceBlocks]);
  const globalTimelineDuration = Math.max(1000, ...globalTimelineTracks.flatMap((track) => track.clips.map((clip) => clip.start + clip.duration)));
  const timelinePreviewState = useMemo(() => getTimelinePreviewState({ sprites: previewSprites, scenes: previewScenes, initialSceneId: "scene-1", blocks: timelineSourceBlocks, timeMs: globalTimelineTime }), [previewSprites, previewScenes, timelineSourceBlocks, globalTimelineTime]);
  const displayedPreviewSceneId = runControllerRef.current || globalTimelineTime <= 0 ? activeSceneId : timelinePreviewState.activeSceneId;
  const savedPreviewSprites = runControllerRef.current ? previewSprites : timelinePreviewState.sprites;
  const spriteDraftName = spriteName.trim();
  const spriteDraftPreview = rightTab === "sprites" && spriteDraftName && !previewSprites[spriteDraftName]
    ? {
        [spriteDraftName]: {
          name: spriteDraftName,
          sceneId: activeSceneId || "scene-1",
          x: 150,
          y: 110,
          direction: 0,
          radius: 24,
          visible: true,
          appearance: spriteCostumes[0]?.shapes?.length
            ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildCostumeSvg(spriteCostumes[0].shapes))
            : "⭐",
        },
      }
    : {};
  const displayedPreviewSprites = { ...savedPreviewSprites, ...spriteDraftPreview };
  const scenePreviewScale = Math.max(0.05, Math.min((device === "mobile" ? 360 : 480) / Math.max(1, Number(worldSize.width) || 2000), (device === "mobile" ? 640 : 360) / Math.max(1, Number(worldSize.height) || 1200)));
  useEffect(() => {
    if (!globalTimelinePlaying) return undefined;
    let start = null;
    let frameId = 0;
    const tick = (timestamp) => {
      if (start === null) start = timestamp - globalTimelineTime;
      const next = Math.min(globalTimelineDuration, timestamp - start);
      setGlobalTimelineTime(next);
      if (next >= globalTimelineDuration) setGlobalTimelinePlaying(false);
      else frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [globalTimelinePlaying, globalTimelineDuration]);
  const keyframePreviewPosition = useMemo(() => {
    let previous = { x: 40, y: 40, degrees: 0 };
    let elapsed = Math.max(0, keyframePreviewTime);
    for (const frame of keyframeFrames) {
      const duration = Math.min(10000, Math.max(40, Number(frame.duration) || 600));
      const target = {
        x: frame.x === "" || frame.x == null ? previous.x : Number(frame.x),
        y: frame.y === "" || frame.y == null ? previous.y : Number(frame.y),
        degrees: frame.degrees === "" || frame.degrees == null ? previous.degrees : Number(frame.degrees),
      };
      if (elapsed <= duration) {
        const progress = Math.min(1, elapsed / duration);
        const eased = frame.easing === "ease-in" ? progress * progress
          : frame.easing === "ease-out" ? 1 - (1 - progress) * (1 - progress)
          : frame.easing === "ease-in-out" ? progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2
          : progress;
        return { x: previous.x + (target.x - previous.x) * eased, y: previous.y + (target.y - previous.y) * eased, degrees: previous.degrees + (target.degrees - previous.degrees) * eased };
      }
      elapsed -= duration;
      previous = target;
    }
    return previous;
  }, [keyframeFrames, keyframePreviewTime]);

  const handleRoomEvent = (event) => {
    if (event?.event_name === "motamii-state" && event.payload?.sender && event.payload?.state) {
      const sender = String(event.payload.sender);
      const state = event.payload.state;
      const sprites = state.sprites && typeof state.sprites === "object" && !Array.isArray(state.sprites) ? state.sprites : {};
      const label = String(state.playerName || state.displayName || ("Joueur " + sender.slice(-4))).slice(0, 32);
      setRemoteRoomSprites((current) => {
        const next = current.filter((player) => player.id !== sender);
        next.push({ id: sender, label, sprites: Object.entries(sprites).slice(0, 32).map(([name, sprite]) => ({ name, ...sprite })) });
        return next.slice(-8);
      });
    }
    addExecutionLog("info", "Multijoueur", "Événement reçu : " + (event?.event_name || "inconnu"));
  };

  const addExecutionLog = (level, source, message, details = "") => {
    const entry = { id: Date.now() + Math.random(), time: new Date().toLocaleTimeString("fr-FR"), level, source, message, details };
    setExecutionLog((old) => [entry, ...old].slice(0, 200));
  };

  const saveApiConnection = () => {
    try {
      const connection = validateApiConnection(apiConnectionDraft);
      setApiConnections((old) => [...old.filter((item) => item.name.toLowerCase() !== connection.name.toLowerCase()), connection]);
      setApiConnectionDraft({ name: "", baseUrl: "", headers: '{"Accept":"application/json"}' });
      notify("Connexion API enregistrée pour cette session.");
    } catch (error) { notify(error.message); }
  };
  const saveAuthConfig = () => {
    try { const config = validateAuthConfig(authDraft); setAuthConfig(config); authClientRef.current = null; notify("Configuration d’authentification validée pour cette session."); }
    catch (error) { notify(error.message); }
  };
  const runApiTest = async () => {
    setApiTestBusy(true);
    setApiTestResult(null);
    try {
      const result = await testPublicApiRequest(apiTestDraft);
      setApiTestResult({ ...result, testedAt: new Date().toLocaleTimeString("fr-FR") });
    } catch (error) {
      setApiTestResult({ error: error.message, testedAt: new Date().toLocaleTimeString("fr-FR") });
    } finally { setApiTestBusy(false); }
  };
  const applyConnectionToTester = (name) => {
    const connection = apiConnections.find((item) => item.name === name);
    if (!connection) return;
    setApiTestDraft((old) => ({ ...old, url: connection.baseUrl, headers: JSON.stringify(connection.headers, null, 2) }));
    setApiTestResult(null);
  };
  const removeApiConnection = (name) => setApiConnections((old) => old.filter((item) => item.name !== name));
  const applyApiConnection = (connectionName) => {
    const connection = apiConnections.find((item) => item.name === connectionName);
    updateBlock("connectionName", connectionName);
    if (connection) {
      updateBlock("url", connection.baseUrl);
      updateBlock("headers", JSON.stringify(connection.headers, null, 2));
      notify("Configuration de connexion appliquée au bloc.");
    }
  };

  const notify = (message) => {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(""), 2400);
  };

  const switchCodeWorkspace = (nextSprite) => {
    if (nextSprite === activeCodeSprite) return;
    setSpriteWorkspaces((old) => ({ ...old, [activeCodeSprite]: blocks }));
    const nextBlocks = spriteWorkspaces[nextSprite] || [];
    setBlocks(nextBlocks);
    setActiveCodeSprite(nextSprite);
    setActiveChainId("main");
    setSelected(nextBlocks[0]?.id ?? null);
  };

  const addBlock = (type, parentId = null, branch = "then", destinationChainId = null, placement = null) => {
    const next = makeBlock(type);
    if (type === "set-sprite-scene") {
      const availableScenes = Object.values(previewScenes);
      const destination = availableScenes.find((scene) => scene.id !== activeSceneId) || availableScenes[0];
      next.sceneId = destination ? destination.id : "";
    }
    if (activeCodeSprite.startsWith("__scene__:")) next.sceneId = activeCodeSprite.slice("__scene__:".length);
    else if (activeCodeSprite !== "__global__") {
      if (next.type === "event-sprite-enter") next.spriteName = activeCodeSprite;
      else if (Object.prototype.hasOwnProperty.call(next, "name")) next.name = activeCodeSprite;
    }
    if (!parentId) { next.chainId = destinationChainId || activeChainId || "main"; setBlocks((old) => { const updated = placement?.targetId ? insertBlockRelativeToChain(old, next, placement.targetId, placement.position, next.chainId) : [...old, next]; if (updated === old) notify("Connexion incompatible : ce bloc ne peut pas être placé ici."); return updated; }); }
    else {
      setBlocks((old) => {
        const updated = placement?.targetId
          ? insertBlockRelativeToTarget(old, next, placement.targetId, placement.position, destinationChainId || activeChainId || "main")
          : insertBlockIntoSlot(old, parentId, branch, next);
        if (updated === old) notify("Ce bloc n’est pas compatible avec cet emplacement.");
        return updated;
      });
    }
    setSelected(next.id);
  };

  const replaceBlockType = (nextType) => {
    if (!current || !templates[nextType]) return;
    const replacement = { id: current.id, type: nextType, ...templates[nextType] };
    const replace = (items) => (items || []).map((block) => block.id === current.id
      ? replacement
      : {
          ...block,
          then: block.then ? replace(block.then) : block.then,
          else: block.else ? replace(block.else) : block.else,
          body: block.body ? replace(block.body) : block.body,
        });
    setBlocks((old) => replace(old));
    notify("Type de bloc remplacé. Les anciens paramètres ont été réinitialisés.");
  };

  const updateBlock = (key, value) => {
    const update = (items) => items.map((b) => b.id === selected
      ? { ...b, [key]: value }
      : { ...b, then: b.then ? update(b.then) : b.then, else: b.else ? update(b.else) : b.else, body: b.body ? update(b.body) : b.body });
    setBlocks((old) => update(old));
  };

  const updateTimelineBlock = (blockId, transform) => {
    const update = (items) => (items || []).map((block) => block.id === blockId
      ? transform(block)
      : { ...block, then: block.then ? update(block.then) : block.then, else: block.else ? update(block.else) : block.else, body: block.body ? update(block.body) : block.body });
    setBlocks((old) => update(old));
    setSpriteWorkspaces((old) => Object.fromEntries(Object.entries(old).map(([name, items]) => [name, update(items)])));
  };
  const updateTimelineClip = (clip, changes) => {
    updateTimelineBlock(clip.blockId, (block) => {
      if (clip.kind === "costume") {
        const durations = [...(block.costumeDurations || block.costumes.map(() => 180))];
        const starts = [...(block.costumeTimelineStarts || [])];
        if (changes.duration !== undefined) durations[clip.index] = Math.min(5000, Math.max(40, changes.duration));
        if (changes.start !== undefined) starts[clip.index] = Math.max(0, changes.start);
        return { ...block, costumeDurations: durations, costumeTimelineStarts: starts };
      }
      if (clip.kind === "motion") {
        const keyframes = (block.keyframes || []).map((frame, index) => index === clip.index ? {
          ...frame,
          ...(changes.duration !== undefined ? { duration: String(Math.min(10000, Math.max(40, changes.duration))) } : {}),
          ...(changes.start !== undefined ? { timelineStartMs: Math.max(0, changes.start) } : {}),
        } : frame);
        return { ...block, keyframes };
      }
      return {
        ...block,
        ...(changes.duration !== undefined ? { timelineDurationMs: Math.min(clip.kind === "video" ? 600000 : 10000, Math.max(100, changes.duration)) } : {}),
        ...(changes.start !== undefined ? { timelineStartMs: Math.max(0, changes.start) } : {}),
      };
    });
  };
  const updateKeyframe = (index, key, value) => updateBlock("keyframes", (current?.keyframes || []).map((frame, frameIndex) => frameIndex === index ? { ...frame, [key]: value } : frame));
  const addKeyframe = () => updateBlock("keyframes", [...(current?.keyframes || []), { x: "", y: "", width: "", height: "", degrees: "", duration: "600", easing: "ease-out" }]);
  const removeKeyframe = (index) => updateBlock("keyframes", (current?.keyframes || []).filter((_, frameIndex) => frameIndex !== index));
  const moveKeyframe = (index, offset) => {
    const frames = [...(current?.keyframes || [])];
    const target = index + offset;
    if (target < 0 || target >= frames.length) return;
    [frames[index], frames[target]] = [frames[target], frames[index]];
    updateBlock("keyframes", frames);
  };

  const removeBlock = (id) => {
    const remove = (items) => items.filter((b) => b.id !== id).map((b) => ({
      ...b, then: b.then ? remove(b.then) : b.then, else: b.else ? remove(b.else) : b.else, body: b.body ? remove(b.body) : b.body,
    }));
    setBlocks((old) => remove(old));
    if (selected === id) setSelected(null);
  };

  const getDraggedBlockType = () => {
    const source = dragId.current;
    if (typeof source !== "string") return findBlockInTree(blocks, source)?.type || null;
    if (source.startsWith("new:")) return source.slice(4);
    if (source.startsWith("variable:")) return "variable";
    return findBlockInTree(blocks, source)?.type || null;
  };

  const updateDropHint = (event, target = {}) => {
    const sourceType = getDraggedBlockType();
    if (!sourceType || sourceType.startsWith("variable")) {
      setDropHint(null);
      return;
    }
    if (target.blockId) {
      const targetBlock = findBlockInTree(blocks, target.blockId);
      const rect = event.currentTarget?.getBoundingClientRect?.();
      const position = rect && event.clientY >= rect.top + rect.height / 2 ? "after" : "before";
      const source = dragId.current;
      const isNewBlock = typeof source === "string" && source.startsWith("new:");
      const destinationChainId = event.currentTarget?.closest?.(".code-chain-column")?.dataset.chainId || activeChainId || "main";
      const valid = isNewBlock
        ? insertBlockRelativeToTarget(blocks, { id: "__drop_preview__", type: sourceType }, target.blockId, position, destinationChainId) !== blocks
        : moveConnectedStackToTarget(blocks, source, { blockId: target.blockId, position, chainId: destinationChainId }) !== blocks;
      setDropHint({ key: "block:" + target.blockId + ":" + position, valid });
      return;
    }
    if (target.parentId) {
      const source = dragId.current;
      const isNewBlock = typeof source === "string" && source.startsWith("new:");
      const valid = isNewBlock
        ? insertBlockIntoSlot(blocks, target.parentId, target.slot, { id: "__drop_preview__", type: sourceType }) !== blocks
        : moveConnectedStackToTarget(blocks, source, { parentId: target.parentId, slot: target.slot }) !== blocks;
      setDropHint({ key: "slot:" + target.parentId + ":" + target.slot, valid });
      return;
    }
    setDropHint(null);
  };

  const onDrop = (event, target = {}) => {
    event.preventDefault();
    event.stopPropagation();
    const source = dragId.current;
    if (source == null) return;
    setDropHint(null);
    const destinationChainId = event.target?.closest?.(".code-chain-column")?.dataset.chainId || target.chainId || activeChainId || "main";
    const targetSocket = event.target?.closest?.("[data-socket-block]");
    if (typeof source === "string" && source.startsWith("variable:") && targetSocket) {
      insertVariableReference(targetSocket.dataset.socketBlock, targetSocket.dataset.socketName, source.slice(9));
      dragId.current = null;
      return;
    }
    const targetElement = event.currentTarget?.matches?.("[data-block-id]") ? event.currentTarget : event.target?.closest?.("[data-block-id]");
    const targetId = target.blockId ?? targetElement?.dataset.blockId;
    const rect = targetElement?.getBoundingClientRect?.();
    const position = rect && event.clientY >= rect.top + rect.height / 2 ? "after" : "before";
    if (typeof source === "string" && source.startsWith("new:")) {
      addBlock(source.slice(4), target.parentId ?? null, target.slot ?? "then", destinationChainId,
        targetId ? { targetId, position } : null);
    } else {
      setBlocks((old) => {
        const updated = targetId
          ? moveConnectedStackToTarget(old, source, { blockId: targetId, position, chainId: destinationChainId })
          : target.parentId != null
            ? moveConnectedStackToTarget(old, source, { parentId: target.parentId, slot: target.slot, index: target.index })
            : moveConnectedStackToTarget(old, source, { chainId: destinationChainId });
        if (updated === old) notify("Connexion incompatible ou déplacement impossible.");
        return updated;
      });
      setSelected(source);
    }
    dragId.current = null;
  };

  const moveBlockByStep = (blockId, direction) => {
    const find = (items, parentId = null, slot = null) => {
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (item.id === blockId) return { parentId, slot, index };
        for (const childSlot of ["then", "else", "body"]) {
          const found = find(item[childSlot] || [], item.id, childSlot);
          if (found) return found;
        }
      }
      return null;
    };
    const location = find(blocks);
    if (!location) return;
    const siblings = location.parentId
      ? (findBlockInTree(blocks, location.parentId)?.[location.slot] || [])
      : blocks;
    const targetIndex = Math.max(0, Math.min(location.index + direction, siblings.length - 1));
    if (targetIndex === location.index) return;
    setBlocks((old) => location.parentId == null
      ? moveBlockWithinChain(old, blockId, direction)
      : moveBlock(old, blockId, { parentId: location.parentId, slot: location.slot, index: targetIndex }));
  };

  const insertVariableReference = (targetId, previousName, nextName) => {
    const replace = (items) => (items || []).map((item) => item.id === targetId
      ? { ...item, value: String(item.value || "").replace("$" + previousName, "$" + nextName) }
      : { ...item, then: item.then ? replace(item.then) : item.then, else: item.else ? replace(item.else) : item.else, body: item.body ? replace(item.body) : item.body });
    setBlocks((old) => replace(old));
    notify("Variable insérée dans le bloc.");
  };

  const renderBlockValue = (value, ownerBlockId = null) => {
    const parts = String(value || "Configurer ce bloc").split(/(\$[\wÀ-ÿ-]+)/g);
    return parts.map((part, index) => part.startsWith("$")
      ? <span className="block-variable-socket" key={index} data-socket-block={ownerBlockId || ""} data-socket-name={part.slice(1)} title="Dépose une variable ici">{part.slice(1)}</span>
      : part);
  };

  const renderBlock = (block, index, parentId = null, slot = null) => {
    const meta = catalog.flatMap((category) => category.items).find((item) => item[0] === block.type);
    const Icon = meta?.[3] || Blocks;
    const color = catalog.find((category) => category.items.some((item) => item[0] === block.type))?.color || "purple";
    const slots = ["condition", "if-sprite-touching", "if-sprite-grounded", "auth-require-user"].includes(block.type)
      ? [{ key: "then", label: block.type === "condition" ? "ALORS" : block.type === "if-sprite-touching" ? "SI CONTACT" : block.type === "if-sprite-grounded" ? "AU SOL" : "CONNECTÉ", items: block.then || [] }, { key: "else", label: block.type === "condition" ? "SINON" : block.type === "if-sprite-touching" ? "SINON" : block.type === "if-sprite-grounded" ? "EN L’AIR" : "NON CONNECTÉ", items: block.else || [] }]
      : block.type === "repeat" ? [{ key: "body", label: "FAIRE", items: block.body || [] }]
      : block.type.startsWith("event-") ? [{ key: "body", label: "EXÉCUTER", items: block.body || [] }] : [];

    return <React.Fragment key={block.id}>
      <article draggable data-block-id={block.id} data-parent-id={parentId || ""} data-slot={slot || ""} data-index={index}
        onContextMenu={(event) => { if (dragId.current != null) event.preventDefault(); }}
        onDragStart={(event) => { event.stopPropagation(); dragId.current = block.type === "variable" ? "variable:" + block.value : block.id; event.dataTransfer?.setData("text/plain", String(dragId.current)); }}
        onDragEnd={() => { dragId.current = null; }}
        onDragOver={(event) => { event.preventDefault(); updateDropHint(event, { parentId, slot, blockId: block.id }); }}
        onDragLeave={() => setDropHint((hint) => hint?.key.startsWith("block:" + block.id + ":") ? null : hint)}
        onDrop={(event) => onDrop(event, { parentId, slot, index, blockId: block.id, chainId: event.currentTarget.closest?.(".code-chain-column")?.dataset.chainId || activeChainId || "main" })}
        onClick={() => setSelected(block.id)}
        className={`workspace-block type-${block.type} ${selected === block.id ? "selected" : ""} ${color} ${dropHint?.key.startsWith("block:" + block.id + ":") ? (dropHint.valid ? "drop-valid-" + dropHint.key.split(":").at(-1) : "drop-invalid") : ""}`}>
        <div className="block-topline"><span className="drag-grip" role="button" tabIndex={0} aria-label="Déplacer le bloc" onTouchStart={(event) => { event.stopPropagation(); event.preventDefault(); dragId.current = block.type === "variable" ? "variable:" + block.value : block.id; }} onTouchMove={(event) => {
          if (dragId.current == null) return;
          event.preventDefault();
          const touch = event.touches?.[0];
          const targetElement = touch ? document.elementFromPoint(touch.clientX, touch.clientY) : null;
          const targetBlock = targetElement?.closest?.("[data-block-id]");
          const targetSlot = targetElement?.closest?.("[data-drop-parent]");
          if (targetSlot) updateDropHint({ currentTarget: targetSlot, clientY: touch.clientY }, { parentId: targetSlot.dataset.dropParent, slot: targetSlot.dataset.dropSlot });
          else if (targetBlock) updateDropHint({ currentTarget: targetBlock, clientY: touch.clientY }, { blockId: targetBlock.dataset.blockId, parentId: targetBlock.dataset.parentId || null, slot: targetBlock.dataset.slot || null });
          else setDropHint(null);
        }} onTouchEnd={(event) => {
          event.stopPropagation();
          const sourceId = dragId.current;
          dragId.current = null;
          setDropHint(null);
          if (sourceId == null) return;
          const touch = event.changedTouches?.[0];
          const targetElement = touch ? document.elementFromPoint(touch.clientX, touch.clientY) : null;
          const targetSocket = targetElement?.closest?.("[data-socket-block]");
          if (typeof sourceId === "string" && sourceId.startsWith("variable:") && targetSocket) {
            insertVariableReference(targetSocket.dataset.socketBlock, targetSocket.dataset.socketName, sourceId.slice(9));
            return;
          }
          const targetBlock = targetElement?.closest?.("[data-block-id]");
          const targetSlot = targetElement?.closest?.("[data-drop-parent]");
          if (targetBlock) {
            const parentId = targetBlock.dataset.parentId || null;
            const target = { parentId, slot: targetBlock.dataset.slot || null, index: Number(targetBlock.dataset.index), chainId: targetBlock.closest?.(".code-chain-column")?.dataset.chainId || activeChainId || "main" };
            const rect = targetBlock.getBoundingClientRect();
            const position = touch.clientY >= rect.top + rect.height / 2 ? "after" : "before";
            setBlocks((old) => moveConnectedStackToTarget(old, sourceId, {
              blockId: targetBlock.dataset.blockId, position, chainId: target.chainId,
            }));
          } else if (targetSlot) {
            setBlocks((old) => moveConnectedStackToTarget(old, sourceId, { parentId: targetSlot.dataset.dropParent || null, slot: targetSlot.dataset.dropSlot || null }));
          }
        }} onTouchCancel={() => { dragId.current = null; setDropHint(null); }} onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            moveBlockByStep(block.id, event.key === "ArrowUp" ? -1 : 1);
          }
        }}>⠿</span><span className="block-type-icon"><Icon size={15}/></span><b>{block.label}</b><span className="block-index">#{index + 1}</span><span className="block-order-controls"><button type="button" aria-label="Monter le bloc" onClick={(event) => { event.stopPropagation(); moveBlockByStep(block.id, -1); }}>↑</button><button type="button" aria-label="Descendre le bloc" onClick={(event) => { event.stopPropagation(); moveBlockByStep(block.id, 1); }}>↓</button></span><button className="delete-block" onClick={(event) => { event.stopPropagation(); removeBlock(block.id); }} title="Supprimer"><X size={14}/></button></div>
        <div className="block-summary">{block.type === "auth-require-user" ? "Si un utilisateur est connecté, exécuter CONNECTÉ ; sinon NON CONNECTÉ" : ["variable", "change-variable"].includes(block.type) ? <>{renderBlockValue("$" + block.value, block.id)}{block.type === "variable" ? <> initialisée à <input className="block-number-socket" aria-label="Valeur initiale" type="number" value={block.initial ?? 0} onClick={(event) => { event.stopPropagation(); setSelected(block.id); }} onChange={(event) => updateBlock("initial", event.target.value)} /></> : <> modifier de <input className="block-number-socket" aria-label="Valeur à ajouter" type="number" value={block.amount ?? 1} onClick={(event) => { event.stopPropagation(); setSelected(block.id); }} onChange={(event) => updateBlock("amount", event.target.value)} /></>}</> : block.type === "repeat" ? <>Répéter <input className="block-number-socket" aria-label="Nombre de répétitions" type="number" min="0" value={block.value ?? 3} onClick={(event) => { event.stopPropagation(); setSelected(block.id); }} onChange={(event) => updateBlock("value", event.target.value)} /> fois</> : renderBlockValue(block.value, block.id)}{block.action ? <span className="block-action"> → {block.action}</span> : null}</div>
        {slots.length > 0 && <div className="nested-slots">{slots.map((nested) =>
          <div className={`nested-slot ${dropHint?.key === "slot:" + block.id + ":" + nested.key ? (dropHint.valid ? "drop-valid" : "drop-invalid") : ""}`} key={nested.key} data-drop-parent={block.id} data-drop-slot={nested.key} onDragOver={(event) => { event.preventDefault(); updateDropHint(event, { parentId: block.id, slot: nested.key }); }} onDragLeave={() => setDropHint((hint) => hint?.key === "slot:" + block.id + ":" + nested.key ? null : hint)} onDrop={(event) => onDrop(event, { parentId: block.id, slot: nested.key })}>
            <b>{nested.label}</b>
            <div className="nested-stack">{nested.items.map((child, childIndex) => renderBlock(child, childIndex, block.id, nested.key))}</div>
            <button onClick={(event) => { event.stopPropagation(); addBlock("text", block.id, nested.key); }}>+ Ajouter un bloc</button>
          </div>
        )}</div>}
      </article>
    </React.Fragment>;
  };

  const previewHtml = useMemo(() => {
    const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    return blocks.map((b) => {
      if (b.type === "heading") return `<h1>${esc(b.value)}</h1>`;
      if (b.type === "text") return `<p>${esc(b.value)}</p>`;
      if (b.type === "button") return '<button onclick="alert(' + esc(JSON.stringify(String(b.action || "Bonjour !"))) + ')">' + esc(b.value) + '</button>';
      if (b.type === "image") return `<img src="${esc(b.value)}" alt="${esc(b.alt)}" />`;
      if (b.type === "section") return `<section><h2>${esc(b.value)}</h2></section>`;
      return "";
    }).join("\n");
  }, [blocks]);

  const normalizeImportedBlocks = (items, depth = 0) => {
    if (!Array.isArray(items) || depth > 20 || items.length > 2000) throw new Error("Structure des blocs invalide ou trop volumineuse.");
    return items.map((item, index) => {
      if (!item || typeof item !== "object" || Array.isArray(item) || typeof item.type !== "string") throw new Error("Bloc invalide à la position " + (index + 1) + ".");
      const clean = { ...item };
      for (const key of ["then", "else", "body"]) {
        if (clean[key] !== undefined) clean[key] = normalizeImportedBlocks(clean[key], depth + 1);
      }
      if (clean.id == null) clean.id = Date.now() + index;
      return clean;
    });
  };

  const exportProjectFile = () => {
    try {
      const project = {
        format: "motamii-project",
        version: 1,
        name: projectName || "Mon projet",
        blocks,
        spriteWorkspaces: { ...spriteWorkspaces, [activeCodeSprite]: blocks },
        level: JSON.parse(serializeLevelProject({ worldSize, scenes: previewScenes, activeSceneId, sprites: previewSprites, platforms: previewPlatforms, controlledSpriteName, parallaxPreset }),),
        exportedAt: new Date().toISOString(),
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = (projectName || "motamii").trim().replace(/[^a-z0-9-_]+/gi, "-") + ".motamii";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Projet Motamii exporté. Tu pourras le réimporter pour continuer.");
    } catch (error) {
      notify("Export du projet impossible : " + error.message);
    }
  };

  const submitMotamiiAccount = async (event) => {
    event.preventDefault();
    if (!supabase) {
      notify("La connexion commune n'est pas encore configurée sur l'hébergement de Studio.");
      return;
    }
    setAccountBusy(true);
    try {
      const result = accountMode === "signup"
        ? await supabase.auth.signUp({ email: accountEmail.trim(), password: accountPassword })
        : await supabase.auth.signInWithPassword({ email: accountEmail.trim(), password: accountPassword });
      if (result.error) throw result.error;
      if (result.data?.session) {
        setAccountSession(result.data.session);
        setAccountOpen(false);
        setAccountPassword("");
        notify("Connexion Motamii réussie.");
      } else if (accountMode === "signup") {
        setAccountPassword("");
        notify("Compte créé. Vérifie ton e-mail si une confirmation est demandée, puis connecte-toi.");
      } else {
        notify("Connexion reçue, mais aucune session active n'a été fournie.");
      }
    } catch (error) {
      notify("Connexion Motamii impossible : " + error.message);
    } finally {
      setAccountBusy(false);
    }
  };

  const signOutMotamiiAccount = async () => {
    if (!supabase) return;
    setAccountBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAccountSession(null);
      setAccountPassword("");
      setAccountOpen(false);
      notify("Déconnexion Motamii effectuée.");
    } catch (error) {
      notify("Déconnexion impossible : " + error.message);
    } finally {
      setAccountBusy(false);
    }
  };

  const saveToMotamiiStorage = async () => {
    try {
      const project = {
        format: "motamii-project",
        version: 1,
        name: projectName || "Mon projet",
        blocks,
        spriteWorkspaces: { ...spriteWorkspaces, [activeCodeSprite]: blocks },
        level: JSON.parse(serializeLevelProject({ worldSize, scenes: previewScenes, activeSceneId, sprites: previewSprites, platforms: previewPlatforms, controlledSpriteName, parallaxPreset })),
        exportedAt: new Date().toISOString(),
      };
      const item = await saveProjectToMotamii(project);
      notify("Projet enregistré dans Motamii Stockage : " + item.name);
    } catch (error) {
      notify("Enregistrement Motamii impossible : " + error.message);
    }
  };

  const openFromMotamiiStorage = async () => {
    try {
      const projects = await listMotamiiProjects();
      if (!projects.length) {
        notify("Aucun projet Studio trouvé dans ton Motamii Stockage.");
        return;
      }
      const choices = projects.map((item, index) => (index + 1) + ". " + item.name).join("\n");
      const answer = window.prompt("Choisis le numéro du projet à ouvrir :\\n\\n" + choices, "1");
      if (answer === null) return;
      const index = Number(answer) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= projects.length) {
        notify("Numéro de projet invalide.");
        return;
      }
      const item = projects[index];
      const blob = await downloadMotamiiProject(item.id);
      const file = new File([blob], item.name, { type: "application/json" });
      await importProjectFile({ target: { files: [file], value: "" } });
    } catch (error) {
      notify("Ouverture depuis Motamii impossible : " + error.message);
    }
  };

  const importProjectFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("Le fichier dépasse la limite de 15 Mo.");
      const parsed = JSON.parse(await file.text());
      if (!parsed || parsed.format !== "motamii-project" || parsed.version !== 1) throw new Error("Ce fichier n’est pas un projet Motamii compatible.");
      const importedBlocks = normalizeImportedBlocks(parsed.blocks);
      const importedWorkspaces = {};
      if (parsed.spriteWorkspaces !== undefined) {
        if (!parsed.spriteWorkspaces || typeof parsed.spriteWorkspaces !== "object" || Array.isArray(parsed.spriteWorkspaces)) throw new Error("Espaces de sprites invalides.");
        for (const [name, items] of Object.entries(parsed.spriteWorkspaces)) {
          if (name.length > 120) throw new Error("Nom de sprite invalide.");
          importedWorkspaces[name] = normalizeImportedBlocks(items);
        }
      }
      if (typeof parsed.name !== "string" || parsed.name.length > 120) throw new Error("Nom de projet invalide.");
      setBlocks(importedBlocks);
      setSpriteWorkspaces(importedWorkspaces);
      setActiveCodeSprite("__global__");
      setProjectName(parsed.name || "Projet importé");
      setSelected(importedBlocks[0]?.id ?? null);
      if (parsed.level && typeof parsed.level === "object") {
        try {
          const level = parseLevelProject(JSON.stringify(parsed.level));
          setPhysicsRunning(false);
          setLevelEditMode(false);
          setLevelTool("select");
          setSelectedLevelItem(null);
          levelDrag.current = null;
          setWorldSize(level.worldSize);
          setPreviewScenes(level.scenes);
          setActiveSceneId(level.activeSceneId);
          setPreviewSprites(level.sprites);
          setPreviewPlatforms(level.platforms);
          setControlledSpriteName(level.controlledSpriteName);
          setParallaxPreset(level.parallaxPreset);
        } catch (levelError) {
          notify("Blocs importés, mais niveau ignoré : " + levelError.message);
        }
      }
      setRunMessage("");
      setExecutionLog([]);
      notify("Projet importé : " + importedBlocks.length + " bloc(s). Tu peux reprendre sa modification.");
    } catch (error) {
      notify("Import impossible : " + error.message);
    } finally {
      event.target.value = "";
    }
  };

  const exportLevel = () => {
    try {
      const json = serializeLevelProject({
        worldSize,
        scenes: previewScenes,
        activeSceneId,
        sprites: previewSprites,
        platforms: previewPlatforms,
        controlledSpriteName,
        parallaxPreset,
      });
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = (projectName || "motamii").trim().replace(/[^a-z0-9-_]+/gi, "-") + "-niveau.json";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Niveau exporté au format JSON.");
    } catch (error) {
      notify("Export impossible : " + error.message);
    }
  };

  const importLevel = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Le fichier dépasse la limite de 10 Mo.");
      const level = parseLevelProject(await file.text());
      setPhysicsRunning(false);
      setLevelEditMode(false);
      setLevelTool("select");
      setSelectedLevelItem(null);
      levelDrag.current = null;
      setWorldSize(level.worldSize);
      setPreviewScenes(level.scenes);
      setActiveSceneId(level.activeSceneId);
      setPreviewSprites(level.sprites);
      setPreviewPlatforms(level.platforms);
      setControlledSpriteName(level.controlledSpriteName);
      setParallaxPreset(level.parallaxPreset);
      setRunMessage("");
      notify("Niveau importé : " + Object.keys(level.scenes).length + " scène(s), " + Object.keys(level.sprites).length + " sprite(s).");
    } catch (error) {
      notify("Import impossible : " + error.message);
    } finally {
      event.target.value = "";
    }
  };

  const exportGame = () => {
    try {
      const allCodeBlocks = [...Object.entries(spriteWorkspaces).filter(([name]) => name !== activeCodeSprite).flatMap(([, items]) => items || []), ...blocks];
      const result = generateGameProject({ name: projectName, level: { worldSize, scenes: previewScenes, activeSceneId, sprites: previewSprites, platforms: previewPlatforms, controlledSpriteName, parallaxPreset }, blocks: allCodeBlocks, authConfig });
      Object.entries(result.files).forEach(([filename, fileContent], index) => {
        window.setTimeout(() => {
          const mime = filename.endsWith(".html") ? "text/html" : filename.endsWith(".css") ? "text/css" : "text/javascript";
          const url = URL.createObjectURL(new Blob([fileContent], { type: mime }));
          const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, index * 250);
      });
      notify("Le jeu autonome a été généré (3 fichiers).");
      addExecutionLog("success", "Export du jeu", "Moteur autonome généré avec scènes, sprites et plateformes.");
    } catch (error) {
      notify("Export du jeu impossible : " + error.message);
      addExecutionLog("error", "Export du jeu", error.message);
    }
  };

  const exportHtml = () => {
    try {
      const allCodeBlocks = [...Object.entries(spriteWorkspaces).filter(([name]) => name !== activeCodeSprite).flatMap(([, items]) => items || []), ...blocks];
      const result = generateWebProject({ name: projectName, blocks: allCodeBlocks, authConfig });
      Object.entries(result.files).forEach(([filename, content], index) => {
        window.setTimeout(() => {
          const url = URL.createObjectURL(new Blob([content], {
            type: filename.endsWith(".html") ? "text/html" : filename.endsWith(".css") ? "text/css" : "text/javascript",
          }));
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, index * 250);
      });
      notify("Les 3 fichiers du site ont été générés.");
      if (result.validation.warnings.length) {
        setRunMessage(result.validation.warnings.join("\n"));
      }
    } catch (error) {
      notify(error.validation?.errors?.join("\n") || "Impossible de générer le projet.");
    }
  };

  const performAudioAction = (action) => {
    const players = audioPlayersRef.current;
    const key = action.channel === "music" ? "music" : "sound:" + action.name;
    if (action.type === "stop") {
      const targets = action.channel === "sound" && !action.name
        ? Array.from(players.keys()).filter((item) => item.startsWith("sound:"))
        : [key];
      targets.forEach((target) => {
        const player = players.get(target);
        if (player) { player.pause(); player.currentTime = 0; players.delete(target); }
      });
      return;
    }
    if (action.type === "volume") {
      const player = players.get(key);
      if (player) player.volume = Math.max(0, Math.min(1, action.volume));
      return;
    }
    if (action.type === "play") {
      const previous = players.get(key);
      if (previous) { previous.pause(); previous.currentTime = 0; }
      const player = new window.Audio(action.src);
      player.preload = "auto";
      player.playbackRate = globalPlaybackRate;
      player.loop = Boolean(action.loop);
      player.volume = Math.max(0, Math.min(1, action.volume));
      if (Number(action.seekMs) > 0) {
        const seekSeconds = Number(action.seekMs) / 1000;
        const applySeek = () => { try { player.currentTime = seekSeconds; } catch {} };
        player.addEventListener("loadedmetadata", applySeek, { once: true });
        applySeek();
      }
      players.set(key, player);
      const playback = player.play();
      if (playback && typeof playback.catch === "function") playback.catch((error) => {
        addExecutionLog("warning", "Audio", "Lecture audio bloquée ou indisponible.", error.message);
      });
    }
  };

  const performVideoAction = (action) => {
    const players = videoPlayersRef.current;
    const currentPlayer = players.get(action.name);
    if (action.type === "pause") { currentPlayer?.pause(); return; }
    if (action.type === "resume") {
      if (currentPlayer) currentPlayer.play().catch((error) => addExecutionLog("warning", "Vidéo", "Lecture vidéo bloquée ou indisponible.", error.message));
      return;
    }
    if (action.type === "stop") {
      if (currentPlayer) { currentPlayer.pause(); try { currentPlayer.currentTime = 0; } catch {} }
      return;
    }
    if (action.type === "volume") { if (currentPlayer) currentPlayer.volume = Math.max(0, Math.min(1, action.volume)); return; }
    if (action.type === "play") {
      if (currentPlayer) { currentPlayer.pause(); currentPlayer.remove(); }
      const player = document.createElement("video");
      player.src = action.src;
      player.controls = action.controls !== false;
      player.playsInline = true;
      player.preload = "metadata";
      player.playbackRate = globalPlaybackRate;
      player.loop = Boolean(action.loop);
      player.volume = Math.max(0, Math.min(1, action.volume));
      if (Number(action.seekMs) > 0) {
        const seekSeconds = Number(action.seekMs) / 1000;
        const applySeek = () => { try { player.currentTime = seekSeconds; } catch {} };
        player.addEventListener("loadedmetadata", applySeek, { once: true });
        applySeek();
      }
      player.className = "motamii-video-player";
      player.style.position = "absolute";
      player.style.right = "12px";
      player.style.bottom = "12px";
      player.style.width = "min(360px, calc(100% - 24px))";
      player.style.maxHeight = "42%";
      player.style.zIndex = "20";
      player.style.background = "#000";
      player.style.borderRadius = "8px";
      player.style.objectFit = "contain";
      cameraViewportRef.current?.appendChild(player);
      players.set(action.name, player);
      player.play().catch((error) => addExecutionLog("warning", "Vidéo", "Lecture vidéo bloquée ou indisponible.", error.message));
    }
  };

  const importVideoIntoSelectedBlock = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const supported = ["video/mp4", "video/webm", "video/ogg", "video/x-m4v"];
    if (!supported.includes(file.type)) {
      notify("Format accepté : MP4, WebM, OGV ou M4V.");
      event.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      notify("Vidéo trop volumineuse (25 Mo maximum).");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateBlock("src", String(reader.result || ""));
      notify("Vidéo importée dans le bloc sélectionné.");
    };
    reader.onerror = () => notify("Impossible de lire cette vidéo.");
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const requestProjectInput = (prompt, details = {}) => new Promise((resolve, reject) => {
    inputResolver.current = { resolve, reject };
    setInputValue("");
    setPendingInput({ prompt: String(prompt || ""), kind: details.kind === "number" ? "number" : "text", name: String(details.name || "") });
  });

  const requestMediaInput = (details = {}) => new Promise((resolve, reject) => {
    inputResolver.current = { resolve, reject };
    setPendingInput({ kind: "media", mediaKind: details.kind || "all", prompt: "Choisis un fichier média" });
  });

  const handleProjectMediaFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const allowed = ["image", "audio", "video"];
    const mediaKind = pendingInput?.mediaKind || "all";
    if (!allowed.some((kind) => file.type.startsWith(kind + "/")) || (mediaKind !== "all" && !file.type.startsWith(mediaKind + "/"))) { notify("Le type de fichier ne correspond pas au bloc."); return; }
    if (file.size > 10 * 1024 * 1024) { notify("Le fichier doit faire 10 Mo maximum."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const resolver = inputResolver.current;
      if (!resolver) return;
      const media = { dataUrl: String(reader.result), name: file.name, type: file.type, size: file.size };
      inputResolver.current = null; setPendingInput(null); resolver.resolve(media);
    };
    reader.onerror = () => notify("Impossible de lire ce fichier.");
    reader.readAsDataURL(file);
  };

  const submitProjectInput = (event) => {
    event.preventDefault();
    const resolver = inputResolver.current;
    if (!resolver) return;
    if (pendingInput?.kind === "number" && (inputValue.trim() === "" || !Number.isFinite(Number(inputValue)))) {
      notify("Saisis un nombre valide.");
      return;
    }
    inputResolver.current = null;
    setPendingInput(null);
    resolver.resolve(inputValue);
  };

  const cancelProjectInput = () => {
    const resolver = inputResolver.current;
    inputResolver.current = null;
    setPendingInput(null);
    if (resolver) resolver.reject(new Error("Saisie annulée."));
  };

  const changePlaybackRate = (value) => {
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) return;
    setGlobalPlaybackRate(rate);
    playbackClockRef.current?.setRate(rate);
    audioPlayersRef.current.forEach((player) => { try { player.playbackRate = rate; } catch {} });
    videoPlayersRef.current.forEach((player) => { try { player.playbackRate = rate; } catch {} });
  };

  const captureMediaSnapshot = (atMs) => ({
    capturedAtMs: atMs,
    audio: Array.from(audioPlayersRef.current.entries()).map(([key, player]) => ({
      key, src: player.src, currentTime: Number(player.currentTime) || 0,
      volume: Number(player.volume) || 0, loop: Boolean(player.loop),
      playbackRate: Number(player.playbackRate) || 1, paused: Boolean(player.paused),
      ended: Boolean(player.ended),
    })),
    video: Array.from(videoPlayersRef.current.entries()).map(([name, player]) => ({
      name, src: player.currentSrc || player.src, currentTime: Number(player.currentTime) || 0,
      volume: Number(player.volume) || 0, loop: Boolean(player.loop),
      playbackRate: Number(player.playbackRate) || 1, paused: Boolean(player.paused),
      ended: Boolean(player.ended), controls: Boolean(player.controls),
    })),
  });

  const restoreMediaSnapshot = (media, targetAtMs) => {
    if (!media || !Number.isFinite(Number(media.capturedAtMs))) return;
    const elapsedSeconds = Math.max(0, targetAtMs - Number(media.capturedAtMs)) / 1000 * globalPlaybackRate;
    (Array.isArray(media.audio) ? media.audio : []).forEach((item) => {
      if (!item || typeof item.src !== "string" || !item.src || item.ended) return;
      const mediaElapsed = item.paused ? 0 : elapsedSeconds;
      const seekMs = (Math.max(0, Number(item.currentTime) || 0) * 1000) + mediaElapsed * 1000;
      if (Number.isFinite(seekMs)) {
        performAudioAction({
          type: "play", channel: String(item.key).startsWith("sound:") ? "sound" : "music",
          name: String(item.key).startsWith("sound:") ? String(item.key).slice(6) : "music",
          src: item.src, volume: item.volume, loop: item.loop, seekMs,
        });
        if (item.paused) audioPlayersRef.current.get(item.key)?.pause();
      }
    });
    (Array.isArray(media.video) ? media.video : []).forEach((item) => {
      if (!item || typeof item.src !== "string" || !item.src || item.ended) return;
      const mediaElapsed = item.paused ? 0 : elapsedSeconds;
      const seekMs = (Math.max(0, Number(item.currentTime) || 0) * 1000) + mediaElapsed * 1000;
      if (Number.isFinite(seekMs)) {
        performVideoAction({
          type: "play", name: item.name, src: item.src, volume: item.volume,
          loop: item.loop, controls: item.controls, seekMs,
        });
        if (item.paused) videoPlayersRef.current.get(item.name)?.pause();
      }
    });
  };

  const runProject = async ({ timeline = false, startAtMs = 0, resumeSnapshot = null } = {}) => {
    if (runControllerRef.current) runControllerRef.current.abort();
    audioPlayersRef.current.forEach((player) => { player.pause(); try { player.currentTime = 0; } catch {} });
    audioPlayersRef.current.clear();
    videoPlayersRef.current.forEach((player) => { player.pause?.(); try { player.currentTime = 0; } catch {} player.remove?.(); });
    videoPlayersRef.current.clear();
    const offset = Math.max(0, Math.min(globalTimelineDuration, Number(startAtMs) || 0));
    if (timeline && offset === 0 && !resumeSnapshot) checkpointHistoryRef.current = [];
    if (resumeSnapshot?.media) restoreMediaSnapshot(resumeSnapshot.media, offset);
    const controller = new AbortController();
    const playback = createPlaybackClock(globalPlaybackRate, offset);
    playbackClockRef.current = playback;
    runControllerRef.current = controller;
    setProjectPaused(false);
    if (timeline) { setGlobalTimelineTime(offset); setGlobalTimelinePlaying(true); }
    setPhysicsRunning(false);
    const startedAt = Date.now();
    addExecutionLog("info", "Projet", "Démarrage de l’exécution.");
    try {
      const allCodeBlocks = [...Object.entries(spriteWorkspaces).filter(([name]) => name !== activeCodeSprite).flatMap(([, items]) => items || []), ...blocks];
      const handlers = getEditorEventHandlers(allCodeBlocks);
      const executableBlocks = convertEditorBlocks(allCodeBlocks).blocks;
      if (authConfig?.provider === "supabase" && !authClientRef.current) authClientRef.current = createSupabaseAuthClient(authConfig);
      activeEventHandlersRef.current = handlers;
      setActiveEventHandlers(handlers);
      activeSceneEntryRef.current = activeSceneId;
      if (!resumeSnapshot && offset === 0) {
        await firePreviewEvent("event-scene-enter", activeSceneId, { scenes: previewScenes, activeSceneId, sprites: previewSprites });
        if (activeSceneEntryRef.current === activeSceneId) await firePreviewSpriteEntries(activeSceneId, previewSprites, previewScenes);
      }
      const result = await runEditorProject(allCodeBlocks, { scenes: previewScenes, activeSceneId, platforms: previewPlatforms, onPlatformsChange: (platforms) => setPreviewPlatforms(platforms), onSpritesChange: (sprites) => setPreviewSprites(sprites), onSpriteActivated: (name, sprite, sceneId) => { if (sceneId === activeSceneEntryRef.current && sprite.visible !== false) void startPreviewSpriteScript(name, sceneId); }, onScenesChange: (scenes, activeId, sprites) => { setPreviewScenes(scenes); setActiveSceneId(activeId); if (sprites) setPreviewSprites(sprites); if (activeId && activeId !== activeSceneEntryRef.current) { activeSceneEntryRef.current = activeId; void (async () => { await firePreviewEvent("event-scene-enter", activeId, { scenes, activeSceneId: activeId, sprites }); if (activeSceneEntryRef.current === activeId) await firePreviewSpriteEntries(activeId, sprites || previewSprites, scenes); })(); } }, onAudioAction: performAudioAction, onVideoAction: performVideoAction, input: requestProjectInput, mediaInput: requestMediaInput, onMediaSelected: setMediaPreview, onRoomSubscription: (unsubscribe) => { roomSubscriptionsRef.current.add(unsubscribe); }, onRoomEvent: handleRoomEvent, onRoomPlayersChange: (players) => addExecutionLog("info", "Multijoueur", players.length + " participant(s) dans le salon."), onRoomPresenceChange: (players) => { const online = Array.isArray(players) ? players : []; setOnlineRoomPlayers(online); const ids = new Set(online.map((player) => String(player.user_id || player.presence_key || ""))); setRemoteRoomSprites((current) => current.filter((player) => ids.has(player.id))); addExecutionLog("info", "Présence", players.length + " joueur(s) actuellement en ligne."); }, onRoomError: (error) => addExecutionLog("error", "Multijoueur", error.message), onRoomStatus: (status, error) => { if (status === "RECONNECTING") addExecutionLog("warning", "Multijoueur", "Connexion perdue, reconnexion automatique…"); else if (status === "RECONNECTED") addExecutionLog("success", "Multijoueur", "Connexion rétablie."); else if (status === "DISCONNECTED") addExecutionLog("warning", "Multijoueur", "Connexion au salon interrompue."); else if (status === "PRESENCE_ERROR") addExecutionLog("warning", "Multijoueur", error?.message || "Présence momentanément indisponible."); }, auth: authClientRef.current || undefined, signal: controller.signal, playback, resumeSnapshot: resumeSnapshot || undefined, onCheckpoint: (snapshot) => { const hasUnrestorableAnimation = (items) => (items || []).some((item) => item && (["tween-sprite", "animate-sprite"].includes(item.type) || (["audio-play", "music-play"].includes(item.type) && item.timelineStartMs !== undefined) || hasUnrestorableAnimation(item.then) || hasUnrestorableAnimation(item.else) || hasUnrestorableAnimation(item.body))); if (hasUnrestorableAnimation(executableBlocks.slice(0, snapshot.nextBlockIndex))) return; const atMs = playback.elapsed(); const checkpointSnapshot = { ...snapshot, media: captureMediaSnapshot(atMs) }; const entry = { atMs, snapshot: checkpointSnapshot }; const history = checkpointHistoryRef.current.filter((item) => item.atMs < entry.atMs - 1); history.push(entry); checkpointHistoryRef.current = history.slice(-200); }, waitForTimelineActions: true });
      setPreviewSprites(result.sprites || {});
      setPreviewLists(result.lists || {});
      setPreviewPlatforms(result.platforms || {});
      setPreviewScenes(result.scenes || previewScenes);
      setActiveSceneId(result.activeSceneId || activeSceneId);
      const details = result.output.length ? " Sortie : " + result.output.join(" · ") : "";
      const warnings = result.warnings.length ? " Non exécutés : " + result.warnings.join(" ; ") : "";
      const duration = Date.now() - startedAt;
      setRunMessage("Exécution terminée : " + result.steps + " instructions. " + handlers.length + " déclencheur(s) actif(s)." + details + warnings);
      addExecutionLog("success", "Projet", "Exécution terminée en " + duration + " ms.", result.steps + " instruction(s) · " + handlers.length + " déclencheur(s) actif(s)" + (result.output.length ? " · Sortie : " + result.output.join(" · ") : ""));
      result.warnings.forEach((warning) => addExecutionLog("warning", "Validation", warning));
    } catch (error) {
      if (controller.signal.aborted) {
        setRunMessage("Exécution arrêtée.");
        addExecutionLog("warning", "Projet", "Exécution arrêtée par l’utilisateur.");
      } else {
        setRunMessage("Erreur d’exécution : " + error.message);
        addExecutionLog("error", "Projet", error.message, "L’exécution s’est arrêtée après " + (Date.now() - startedAt) + " ms.");
      }
    } finally {
      if (runControllerRef.current === controller) {
        runControllerRef.current = null;
        playbackClockRef.current = null;
        setProjectPaused(false);
        setGlobalTimelinePlaying(false);
      }
    }
  };

  const handleTimelinePlayback = () => {
    if (runControllerRef.current) {
      if (projectPaused) {
        const currentTime = playbackClockRef.current?.elapsed?.() ?? globalTimelineTime;
        if (Math.abs(globalTimelineTime - currentTime) > 30) {
          const checkpoint = [...checkpointHistoryRef.current].reverse().find((item) => item.atMs <= globalTimelineTime);
          runProject({ timeline: true, startAtMs: globalTimelineTime, resumeSnapshot: checkpoint?.snapshot || null });
          return;
        }
      }
      toggleProjectPause();
      return;
    }
    runProject({ timeline: true, startAtMs: globalTimelineTime });
  };

  const toggleProjectPause = () => {
    const playback = playbackClockRef.current;
    if (!playback) return;
    if (playbackClockRef.current && !projectPaused) {
      playback.pause();
      audioPlayersRef.current.forEach((player) => player.pause());
      videoPlayersRef.current.forEach((player) => player.pause?.());
      setProjectPaused(true);
      setGlobalTimelinePlaying(false);
    } else {
      playback.resume();
      audioPlayersRef.current.forEach((player) => { player.play?.().catch?.(() => {}); });
      videoPlayersRef.current.forEach((player) => { player.play?.().catch?.(() => {}); });
      setProjectPaused(false);
      setGlobalTimelinePlaying(true);
    }
  };

  const stopProject = () => {
    runControllerRef.current?.abort();
    spriteScriptManagerRef.current?.stopAll();
    audioPlayersRef.current.forEach((player) => { player.pause(); player.currentTime = 0; });
    audioPlayersRef.current.clear();
    videoPlayersRef.current.forEach((player) => { player.pause?.(); try { player.currentTime = 0; } catch {} });
    setProjectPaused(false);
    setGlobalTimelinePlaying(false);
  };

  const visibleItems = catalog.find((c) => c.group === activeGroup)?.items || [];
  const currentCostume = spriteCostumes.find((costume) => costume.id === activeCostume) || spriteCostumes[0];
  const selectedShape = currentCostume?.shapes.find((shape) => shape.id === selectedShapeId);
  const updateCostumeShapes = (updater) => setSpriteCostumes((old) => old.map((costume) => costume.id === activeCostume ? { ...costume, shapes: updater(costume.shapes) } : costume));
  const addSpriteShape = (event) => {
    if (!currentCostume || ["select", "eraser"].includes(spriteTool) || event.target.closest?.("[data-shape-id]")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const shape = { id: Date.now() + Math.random(), type: spriteTool, x: Math.round(((event.clientX - rect.left) / rect.width) * 300), y: Math.round(((event.clientY - rect.top) / rect.height) * 220), color: spriteColor, size: spriteToolSize };
    updateCostumeShapes((shapes) => [...shapes, shape]); setSelectedShapeId(shape.id);
  };
  const interactWithShape = (event, shape) => {
    event.stopPropagation();
    if (spriteTool === "eraser") { updateCostumeShapes((shapes) => shapes.filter((item) => item.id !== shape.id)); setSelectedShapeId(null); return; }
    setSelectedShapeId(shape.id);
    if (spriteTool === "select") { event.currentTarget.ownerSVGElement?.setPointerCapture?.(event.pointerId); shapeDrag.current = { id: shape.id, pointerId: event.pointerId }; }
  };
  const moveSelectedShape = (event) => {
    if (!shapeDrag.current || shapeDrag.current.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect(), id = shapeDrag.current.id;
    const x = Math.max(0, Math.min(300, Math.round(((event.clientX - rect.left) / rect.width) * 300)));
    const y = Math.max(0, Math.min(220, Math.round(((event.clientY - rect.top) / rect.height) * 220)));
    updateCostumeShapes((shapes) => shapes.map((shape) => shape.id === id ? { ...shape, x, y } : shape));
  };
  const stopMovingShape = () => { shapeDrag.current = null; };
  const resizeSelectedShape = (size) => updateCostumeShapes((shapes) => shapes.map((shape) => shape.id === selectedShapeId ? { ...shape, size: Number(size) } : shape));
  const addCostume = () => { const next = { id: Date.now(), name: "Costume " + (spriteCostumes.length + 1), shapes: currentCostume ? currentCostume.shapes.map((shape) => ({ ...shape, id: Date.now() + Math.random() })) : [], durationMs: currentCostume?.durationMs || 180 }; setSpriteCostumes((old) => [...old, next]); setActiveCostume(next.id); setSelectedShapeId(null); };
  const moveCostume = (id, offset) => setSpriteCostumes((old) => { const index = old.findIndex((costume) => costume.id === id), target = index + offset; if (index < 0 || target < 0 || target >= old.length) return old; const next = [...old]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  const renameCostume = (id, name) => setSpriteCostumes((old) => old.map((costume) => costume.id === id ? { ...costume, name: name.slice(0, 40) } : costume));
  const deleteCostume = (id) => { if (spriteCostumes.length <= 1) { notify("Conserve au moins un costume dans la timeline."); return; } const index = spriteCostumes.findIndex((costume) => costume.id === id); const next = spriteCostumes.filter((costume) => costume.id !== id); if (id === activeCostume) setActiveCostume(next[Math.max(0, index - 1)]?.id ?? next[0].id); setSpriteCostumes(next); setSelectedShapeId(null); };
  const addSpritePreset = (name, emoji) => { setSpriteName(name); const shape = { id: Date.now() + Math.random(), type: "emoji", emoji, x: 150, y: 110, color: spriteColor, size: 52 }; updateCostumeShapes((shapes) => [...shapes, shape]); setSelectedShapeId(shape.id); };

  const startNewSprite = () => {
    const nextNumber = Object.keys(previewSprites).length + 1;
    let nextName = "Nouveau sprite " + nextNumber;
    while (Object.prototype.hasOwnProperty.call(previewSprites, nextName)) {
      nextName = "Nouveau sprite " + (Number(nextName.replace("Nouveau sprite ", "")) + 1);
    }
    const costumeId = Date.now();
    setSpriteName(nextName);
    setSpriteCostumes([{ id: costumeId, name: "Costume 1", shapes: [], durationMs: 180 }]);
    setActiveCostume(costumeId);
    setSelectedShapeId(null);
    setIsCostumePreviewPlaying(false);
    setSpriteTool("circle");
    notify("Nouvelle création prête. Dessine ton prochain sprite.");
  };

  const saveSpriteToProject = () => {
    const name = spriteName.trim();
    if (!name) { notify("Donne un nom à ton sprite avant de l’enregistrer."); return; }
    if (name.length > 80) { notify("Le nom du sprite doit contenir 80 caractères maximum."); return; }
    if (Object.prototype.hasOwnProperty.call(previewSprites, name)) {
      notify("Un sprite porte déjà ce nom. Choisis un nom différent pour créer un autre sprite.");
      return;
    }
    const costumes = spriteCostumes.map((costume) => (costume.shapes || []).length ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildCostumeSvg(costume.shapes || [])) : "⭐");
    const costumeDurations = spriteCostumes.map((costume) => Math.min(5000, Math.max(40, Number(costume.durationMs) || 180)));
    const appearance = costumes[0] || "⭐";
    setPreviewSprites((old) => {
      const previous = old[name];
      return {
        ...old,
        [name]: {
          ...(previous || {}),
          name,
          sceneId: previous?.sceneId || activeSceneId || "scene-1",
          x: Number.isFinite(Number(previous?.x)) ? previous.x : 150,
          y: Number.isFinite(Number(previous?.y)) ? previous.y : 110,
          direction: previous?.direction || 0,
          appearance,
          costumes,
          costumeDurations,
          costumeIndex: 0,
          radius: previous?.radius || 24
        }
      };
    });
    if (!Object.prototype.hasOwnProperty.call(spriteWorkspaces, name)) {
      setSpriteWorkspaces((old) => ({ ...old, [name]: [] }));
    }
    setSpriteName(name);
    if (activeCodeSprite !== name) switchCodeWorkspace(name);
    setRightTab("properties");
    notify("Sprite « " + name + " » enregistré et ajouté à la barre des sprites.");
  };
  const importSpriteImage = (event) => {
    const file = event.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith("image/")) { notify("Choisis un fichier image."); event.target.value = ""; return; }
    if (file.size > 5 * 1024 * 1024) { notify("Image trop volumineuse (5 Mo maximum)."); event.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => { const shape = { id: Date.now() + Math.random(), type: "image", src: String(reader.result), x: 150, y: 110, color: spriteColor, size: spriteToolSize }; updateCostumeShapes((shapes) => [...shapes, shape]); setSelectedShapeId(shape.id); setSpriteTool("select"); };
    reader.onerror = () => notify("Impossible de lire cette image.");
    reader.readAsDataURL(file); event.target.value = "";
  };
  const importImageIntoSelectedBlock = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)) {
      notify("Format accepté : PNG, JPG, GIF ou WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify("Image trop volumineuse (5 Mo maximum).");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      if (current?.type === "sprite-create") updateBlock("appearance", dataUrl);
      else updateBlock("src", dataUrl);
      notify("Image importée dans le bloc sélectionné.");
    };
    reader.onerror = () => notify("Impossible de lire cette image.");
    reader.readAsDataURL(file);
    event.target.value = "";
  };
  const exportCostume = () => {
    if (!currentCostume) return;
    const blob = new Blob([buildCostumeSvg(currentCostume.shapes)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = (currentCostume.name || "costume").toLowerCase().replace(/[^a-z0-9-]+/g, "-") + ".svg"; link.click();
    URL.revokeObjectURL(url); notify("Costume exporté en SVG.");
  };
  const applyCostumesToBlock = () => {
    if (current?.type !== "sprite-create") { notify("Sélectionne d’abord un bloc « Créer un objet »."); return; }
    const costumes = spriteCostumes.map((costume) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildCostumeSvg(costume.shapes || [])));
    const costumeDurations = spriteCostumes.map((costume) => Math.min(5000, Math.max(40, Number(costume.durationMs) || 180)));
    if (costumes.length < 2) { notify("Crée au moins deux costumes pour préparer une animation."); return; }
    updateBlock("costumes", costumes);
    updateBlock("costumeDurations", costumeDurations);
    updateBlock("appearance", costumes[0]);
    notify(costumes.length + " costumes associés au sprite.");
  };
  const spritePanel = <div className="sprite-studio">
    <div className="sprite-studio-heading"><div><small>ATELIER GRAPHIQUE</small><h3>Créateur de sprites</h3></div><Palette size={20}/></div>
    <label className="field-label">Nom du sprite<input value={spriteName} onChange={(e) => setSpriteName(e.target.value)} /></label>
    <div className="sprite-project-count"><b>{Object.keys(previewSprites).length} sprite{Object.keys(previewSprites).length > 1 ? "s" : ""} dans le projet</b><button type="button" onClick={startNewSprite}><Plus size={13}/> Nouveau sprite</button></div>
    {Object.keys(previewSprites).length > 0 && <div className="sprite-project-list" aria-label="Sprites déjà enregistrés">{Object.values(previewSprites).map((sprite) => <span key={sprite.name}>{sprite.name}</span>)}</div>}
    <div className="sprite-toolbar">{[["select","Sélection",Move],["circle","Cercle",Circle],["rect","Rectangle",Square],["star","Étoile",Star],["eraser","Gomme",Eraser]].map(([tool,label,Icon]) => <button key={tool} className={spriteTool === tool ? "selected-tool" : ""} onClick={() => setSpriteTool(tool)}><Icon size={14}/>{label}</button>)}<label className="sprite-color"><input type="color" value={spriteColor} onChange={(e) => setSpriteColor(e.target.value)}/></label></div>
    <div className={"sprite-drawing-board bg-" + spriteBackground}><svg viewBox="0 0 300 220" role="img" aria-label="Zone de dessin du sprite" onClick={addSpriteShape} onPointerMove={moveSelectedShape} onPointerUp={stopMovingShape} onPointerCancel={stopMovingShape}>
      {currentCostume?.shapes.map((shape) => <g key={shape.id} data-shape-id={shape.id} onPointerDown={(event) => interactWithShape(event, shape)} style={{cursor:spriteTool==="eraser"?"not-allowed":spriteTool==="select"?"move":"pointer"}}>
        {shape.type === "circle" ? <circle cx={shape.x} cy={shape.y} r={shape.size/2} fill={shape.color}/> : shape.type === "rect" ? <rect x={shape.x-shape.size/2} y={shape.y-shape.size/2} width={shape.size} height={shape.size} rx="5" fill={shape.color}/> : shape.type === "star" ? <polygon points={Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5;const r=i%2?shape.size*.22:shape.size*.5;return (shape.x+Math.cos(a)*r)+","+(shape.y+Math.sin(a)*r)}).join(" ")} fill={shape.color}/> : shape.type === "image" ? <image href={shape.src} x={shape.x-shape.size/2} y={shape.y-shape.size/2} width={shape.size} height={shape.size}/> : <text x={shape.x} y={shape.y} textAnchor="middle" dominantBaseline="middle" fontSize={shape.size}>{shape.emoji}</text>}
        {selectedShapeId===shape.id && spriteTool==="select" && <circle cx={shape.x} cy={shape.y} r={Math.max(15,shape.size/2+5)} fill="none" stroke="#bcaaff" strokeDasharray="3 3" pointerEvents="none"/>}
      </g>)}
    </svg>{!currentCostume?.shapes.length && <span className="sprite-board-hint">Choisis un outil puis clique pour dessiner</span>}</div>
    <div className="sprite-board-actions"><label className="sprite-import-button"><Upload size={13}/> Importer une image<input type="file" accept="image/*" onChange={importSpriteImage}/></label><button onClick={exportCostume}><DownloadIcon size={13}/> Exporter SVG</button><button onClick={() => {updateCostumeShapes(() => []);setSelectedShapeId(null);}}><Trash2 size={13}/> Tout effacer</button><button onClick={addCostume}><Plus size={13}/> Nouveau costume</button></div>
    <button className="sprite-save-project-button" onClick={saveSpriteToProject}><FilePlus2 size={14}/> Enregistrer le sprite dans le projet</button>
    <section className="sprite-script-manager"><div className="sprite-timeline-heading"><b>Scripts des sprites</b><div><button onClick={() => spriteScriptManagerRef.current?.pauseAll()} disabled={!Object.values(spriteScriptStatuses).includes("running")}>Pause tout</button><button onClick={() => spriteScriptManagerRef.current?.resumeAll()} disabled={!Object.values(spriteScriptStatuses).includes("paused")}>Reprendre tout</button><button onClick={() => spriteScriptManagerRef.current?.stopAll()} disabled={!Object.values(spriteScriptStatuses).some((status) => ["running","paused"].includes(status))}>Arrêter tout</button></div></div>
      {Object.values(previewSprites).length ? Object.values(previewSprites).map((sprite) => { const status = spriteScriptStatuses[sprite.name] || "idle"; return <div className="sprite-script-row" key={sprite.name}><span><b>{sprite.name}</b><small>{status === "idle" ? "En attente" : status === "running" ? "En cours" : status === "paused" ? "En pause" : status === "finished" ? "Terminé" : status === "stopped" ? "Arrêté" : "Erreur"}</small></span><div>{status === "running" ? <button onClick={() => spriteScriptManagerRef.current?.pause(sprite.name)}>Pause</button> : status === "paused" ? <button onClick={() => spriteScriptManagerRef.current?.resume(sprite.name)}>Reprendre</button> : <button onClick={() => startPreviewSpriteScript(sprite.name)}>Lancer</button>}<button onClick={() => spriteScriptManagerRef.current?.stop(sprite.name)} disabled={!["running","paused"].includes(status)}>Arrêter</button></div></div>; }) : <p className="cost-disclaimer">Enregistre d’abord un sprite pour gérer son script.</p>}
      <p className="cost-disclaimer">Les scripts se déclenchent à l’entrée du sprite dans la scène. Les contrôles agissent séparément sur chaque sprite.</p></section>
    {selectedShape && <div className="sprite-size-control"><label>Taille : {selectedShape.size}px<input type="range" min="8" max="120" value={selectedShape.size} onChange={(e)=>resizeSelectedShape(e.target.value)}/></label><button onClick={()=>{updateCostumeShapes((shapes)=>shapes.filter((shape)=>shape.id!==selectedShapeId));setSelectedShapeId(null);}}>Supprimer la sélection</button></div>}
    <div className="sprite-timeline-heading"><b>Timeline des animations</b><div><button onClick={() => setActiveCostume(spriteCostumes[0]?.id)}>Début</button><button className="sprite-preview-toggle" disabled={spriteCostumes.length < 2} onClick={() => setIsCostumePreviewPlaying((playing) => !playing)}>{isCostumePreviewPlaying ? <><Pause size={12}/> Pause</> : <><Play size={12}/> Prévisualiser</>}</button></div></div>
    <div className="sprite-timeline">{spriteCostumes.map((costume,index)=><div key={costume.id} className={"sprite-timeline-frame" + (activeCostume===costume.id?" active-costume":"")}><button className="sprite-frame-select" onClick={()=>{setActiveCostume(costume.id);setSelectedShapeId(null);}}><img src={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(buildCostumeSvg(costume.shapes||[]))} alt=""/><span>Image {index+1}</span></button><input aria-label={"Nom de l’image "+(index+1)} value={costume.name} onChange={(event)=>renameCostume(costume.id,event.target.value)}/><small>{Math.min(5000,Math.max(40,Number(costume.durationMs)||180))} ms</small><div className="sprite-frame-actions"><button disabled={index===0} onClick={()=>moveCostume(costume.id,-1)} title="Déplacer avant">↑</button><button disabled={index===spriteCostumes.length-1} onClick={()=>moveCostume(costume.id,1)} title="Déplacer après">↓</button><button disabled={spriteCostumes.length<=1} onClick={()=>deleteCostume(costume.id)} title="Supprimer l’image"><Trash2 size={11}/></button></div></div>)}</div>
    {currentCostume && <label className="field-label">Durée de cette image (ms)<input type="number" min="40" max="5000" step="10" value={currentCostume.durationMs || 180} onChange={(event) => { const value = Math.min(5000, Math.max(40, Number(event.target.value) || 40)); setSpriteCostumes((old) => old.map((costume) => costume.id === activeCostume ? { ...costume, durationMs: value } : costume)); }}/><small>Chaque costume peut rester affiché de 40 à 5 000 ms. Cette durée sera utilisée dans les animations.</small></label>}
    <div className="sprite-library"><b>Sprites rapides</b><div>{[["Chat","🐱"],["Personnage","🧑"],["Fantôme","👻"],["Étoile","⭐"],["Fusée","🚀"],["Monstre","👾"]].map(([name,emoji])=><button key={name} onClick={()=>addSpritePreset(name,emoji)}><span>{emoji}</span><small>{name}</small></button>)}</div></div>
    <label className="field-label">Taille des nouvelles formes<input type="range" min="8" max="120" value={spriteToolSize} onChange={(e)=>setSpriteToolSize(Number(e.target.value))}/></label>
    <label className="field-label">Arrière-plan de l’atelier<select value={spriteBackground} onChange={(e)=>setSpriteBackground(e.target.value)}><option value="grid">Grille</option><option value="plain">Uni</option><option value="night">Nuit</option></select></label>
    <button className="sprite-apply-button" onClick={applyCostumesToBlock}>Associer tous les costumes au bloc sélectionné</button>
    <p className="sprite-note">Les images importées restent locales à cette session (5 Mo maximum par image). L’export SVG conserve les formes et images importées.</p>
  </div>;

  const updateCostConfig = (serviceId, section, key, value) => {
    setCostConfig((old) => section === "usage" ? ({ ...old, usage: { ...old.usage, [key]: value === "" ? null : Number(value) } }) : ({ ...old, rates: { ...old.rates, [serviceId]: { ...(old.rates?.[serviceId] || {}), [key]: value === "" ? null : Number(value) } } }));
  };
  const money = (value) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: costEstimate.currency }).format(value);

  const getControlledSprite = (sprites) => {
    const chosen = controlledSpriteName && sprites[controlledSpriteName];
    if (chosen && chosen.physics && (chosen.sceneId || "scene-1") === activeSceneId) return chosen;
    return Object.values(sprites).find((sprite) => sprite?.physics && (sprite.sceneId || "scene-1") === activeSceneId) || null;
  };

  const cameraTarget = getControlledSprite(previewSprites);
  const cameraOffset = cameraTarget
    ? getCameraOffset({
      targetX: cameraTarget.x,
      targetY: cameraTarget.y,
      viewportWidth: cameraViewport.width,
      viewportHeight: cameraViewport.height,
      worldWidth: worldSize.width,
      worldHeight: worldSize.height,
    })
    : { x: 0, y: 0 };
  const parallaxLayers = getParallaxLayers(parallaxPreset);

  const handleLevelPointerDown = (event) => {
    if (!levelEditMode) {
      firePreviewEvent("event-pointer-down");
      return;
    }
    if (levelTool === "platform" && event.target === event.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      const name = "Plateforme " + (Object.keys(previewPlatforms).length + 1);
      const platform = {
        name,
        x: Math.max(0, Math.round(event.clientX - rect.left)),
        y: Math.max(0, Math.round(event.clientY - rect.top)),
        width: 180,
        height: 20,
        sceneId: activeSceneId,
      };
      setPreviewPlatforms((old) => ({ ...old, [name]: platform }));
      setSelectedLevelItem({ type: "platform", name });
      setLevelTool("select");
      event.preventDefault();
      return;
    }
    if (event.target === event.currentTarget) setSelectedLevelItem(null);
    firePreviewEvent("event-pointer-down");
  };

  const startLevelItemDrag = (event, type, name) => {
    if (!levelEditMode) return;
    event.preventDefault();
    event.stopPropagation();
    const item = type === "platform" ? previewPlatforms[name] : previewSprites[name];
    if (!item) return;
    setSelectedLevelItem({ type, name });
    levelDrag.current = { type, name, startX: event.clientX, startY: event.clientY, itemX: item.x, itemY: item.y };
  };

  const moveLevelItem = (event) => {
    const drag = levelDrag.current;
    if (!levelEditMode || !drag) return;
    const x = Math.max(0, Math.min(worldSize.width, Math.round(drag.itemX + event.clientX - drag.startX)));
    const y = Math.max(0, Math.min(worldSize.height, Math.round(drag.itemY + event.clientY - drag.startY)));
    if (drag.type === "platform") {
      setPreviewPlatforms((old) => old[drag.name] ? { ...old, [drag.name]: { ...old[drag.name], x, y } } : old);
    } else {
      setPreviewSprites((old) => old[drag.name] ? { ...old, [drag.name]: { ...old[drag.name], x, y } } : old);
    }
  };

  const finishLevelItemDrag = () => { levelDrag.current = null; };

  const deleteSelectedLevelItem = () => {
    if (!selectedLevelItem) return;
    if (selectedLevelItem.type === "platform") {
      setPreviewPlatforms((old) => { const next = { ...old }; delete next[selectedLevelItem.name]; return next; });
    } else {
      setPreviewSprites((old) => { const next = { ...old }; delete next[selectedLevelItem.name]; return next; });
      if (controlledSpriteName === selectedLevelItem.name) setControlledSpriteName("");
    }
    setSelectedLevelItem(null);
  };

  const cloneSelectedSprite = () => {
    if (selectedLevelItem?.type !== "sprite") return;
    const source = previewSprites[selectedLevelItem.name];
    if (!source) return;
    const baseName = source.name + "-copie";
    let cloneName = baseName;
    let suffix = 2;
    while (previewSprites[cloneName]) {
      cloneName = baseName + "-" + suffix;
      suffix += 1;
    }
    const clone = JSON.parse(JSON.stringify(source));
    clone.name = cloneName;
    clone.x = Math.min(worldSize.width, Math.max(0, Number(clone.x) + 24));
    clone.y = Math.min(worldSize.height, Math.max(0, Number(clone.y) + 24));
    setPreviewSprites((old) => ({ ...old, [cloneName]: clone }));
    setSelectedLevelItem({ type: "sprite", name: cloneName });
    notify("Sprite cloné : " + cloneName);
  };

  const resizeSelectedPlatform = (key, value) => {
    if (selectedLevelItem?.type !== "platform") return;
    const size = Math.max(10, Math.min(2000, Number(value) || 10));
    setPreviewPlatforms((old) => old[selectedLevelItem.name]
      ? { ...old, [selectedLevelItem.name]: { ...old[selectedLevelItem.name], [key]: size } }
      : old);
  };

  const updatePlayerFromKeys = (keys, jump = false) => {
    setPreviewSprites((current) => {
      const player = getControlledSprite(current);
      if (!player?.physics) return current;
      const name = player.name;
      const horizontalSpeed = getHorizontalSpeed(keys);
      const next = { ...current, [name]: { ...player, physics: { ...player.physics } } };
      if (jump && player.physics.grounded) {
        next[name].physics.vy = -420;
        next[name].physics.grounded = false;
      }
      next[name].physics.vx = horizontalSpeed;
      return next;
    });
  };

  const handleGameKeyDown = (event) => {
    const key = event.key.toLowerCase();
    const isMove = ["arrowleft", "arrowright", "a", "d"].includes(key);
    const isJump = isJumpKey(event.key, event.code);
    if (isMove || isJump) {
      event.preventDefault();
      const wasPressed = pressedGameKeys.current.has(key);
      pressedGameKeys.current.add(key);
      updatePlayerFromKeys(pressedGameKeys.current, isJump && !wasPressed && !event.repeat);
    }
    firePreviewEvent("event-key-down", event.key);
  };

  const handleGameKeyUp = (event) => {
    const key = event.key.toLowerCase();
    const isMove = ["arrowleft", "arrowright", "a", "d"].includes(key);
    const isJump = event.code === "Space" || key === " ";
    if (isMove || isJump) {
      event.preventDefault();
      pressedGameKeys.current.delete(key);
      updatePlayerFromKeys(pressedGameKeys.current);
    }
    firePreviewEvent("event-key-up", event.key);
  };

  const releaseGameKeys = () => {
    pressedGameKeys.current.clear();
    updatePlayerFromKeys(pressedGameKeys.current);
  };

  const handleVirtualGameKeyDown = (key, event) => {
    event.preventDefault();
    event.stopPropagation();
    const wasPressed = pressedGameKeys.current.has(key);
    pressedGameKeys.current.add(key);
    updatePlayerFromKeys(pressedGameKeys.current, key === " " && !wasPressed);
    if (!wasPressed) firePreviewEvent("event-key-down", key === " " ? " " : key);
  };

  const handleVirtualGameKeyUp = (key, event) => {
    event.preventDefault();
    event.stopPropagation();
    pressedGameKeys.current.delete(key);
    updatePlayerFromKeys(pressedGameKeys.current);
    firePreviewEvent("event-key-up", key === " " ? " " : key);
  };

  const startPreviewSpriteScript = (spriteName, sceneId = activeSceneEntryRef.current) => {
    if (!spriteName || !sceneId || sceneId !== activeSceneEntryRef.current) return;
    const status = spriteScriptManagerRef.current?.getStatus(spriteName);
    if (status === "running" || status === "paused") return;
    return spriteScriptManagerRef.current?.start(spriteName, { sceneId });
  };

  const firePreviewSpriteEntries = async (sceneId, sprites = previewSprites, scenes = previewScenes) => {
    if (!sceneId || !sprites || typeof sprites !== "object") return;
    const entries = Object.entries(sprites).filter(([, sprite]) => String(sprite.sceneId || "scene-1") === String(sceneId) && sprite.visible !== false);
    for (const [spriteName] of entries) {
      if (activeSceneEntryRef.current !== sceneId) break;
      void startPreviewSpriteScript(spriteName, sceneId);
    }
  };

  const firePreviewEvent = async (type, key = "", sceneContext = null, lifecycle = null) => {
    const matching = activeEventHandlersRef.current.filter((handler) => handler.type === type && (type !== "event-scene-enter" || handler.sceneId === key) && (type !== "event-sprite-enter" || handler.spriteName === key) && (!handler.key || handler.key.toLowerCase() === key.toLowerCase()));
    for (const handler of matching) {
      try {
        const result = await runBlocks(handler.blocks, { signal: lifecycle?.signal, playback: lifecycle?.playback, sprites: sceneContext?.sprites || previewSprites, lists: previewLists, platforms: previewPlatforms, scenes: sceneContext?.scenes || previewScenes, activeSceneId: sceneContext?.activeSceneId || activeSceneId, onPlatformsChange: (platforms) => setPreviewPlatforms(platforms), onSpritesChange: (sprites) => setPreviewSprites(sprites), onSpriteActivated: (name, sprite, sceneId) => { if (sceneId === activeSceneEntryRef.current && sprite.visible !== false) void startPreviewSpriteScript(name, sceneId); }, onScenesChange: (scenes, activeId, sprites) => { setPreviewScenes(scenes); setActiveSceneId(activeId); if (sprites) setPreviewSprites(sprites); if (activeId && activeId !== activeSceneEntryRef.current) { activeSceneEntryRef.current = activeId; void (async () => { await firePreviewEvent("event-scene-enter", activeId, { scenes, activeSceneId: activeId, sprites }); if (activeSceneEntryRef.current === activeId) await firePreviewSpriteEntries(activeId, sprites || previewSprites, scenes); })(); } }, onAudioAction: performAudioAction, onVideoAction: performVideoAction, onRoomSubscription: (unsubscribe) => { roomSubscriptionsRef.current.add(unsubscribe); }, onRoomEvent: handleRoomEvent, onRoomPlayersChange: (players) => addExecutionLog("info", "Multijoueur", players.length + " participant(s) dans le salon."), onRoomError: (error) => addExecutionLog("error", "Multijoueur", error.message), onRoomStatus: (status, error) => { if (status === "RECONNECTING") addExecutionLog("warning", "Multijoueur", "Connexion perdue, reconnexion automatique…"); else if (status === "RECONNECTED") addExecutionLog("success", "Multijoueur", "Connexion rétablie."); else if (status === "DISCONNECTED") addExecutionLog("warning", "Multijoueur", "Connexion au salon interrompue."); else if (status === "PRESENCE_ERROR") addExecutionLog("warning", "Multijoueur", error?.message || "Présence momentanément indisponible."); }, auth: authClientRef.current || undefined });
        setPreviewSprites(result.sprites || {});
        setPreviewLists(result.lists || {});
        setPreviewPlatforms(result.platforms || previewPlatforms);
        setPreviewScenes(result.scenes || previewScenes);
        setActiveSceneId(result.activeSceneId || activeSceneId);
        const output = result.output.length ? " Sortie : " + result.output.join(" · ") : "";
        setRunMessage("Événement exécuté (" + handler.type + "). " + result.steps + " instructions." + output);
        addExecutionLog("success", "Événement · " + handler.type, "Déclencheur exécuté.", result.steps + " instruction(s)" + (result.output.length ? " · " + result.output.join(" · ") : ""));
      } catch (error) {
        setRunMessage("Erreur événement : " + error.message);
        addExecutionLog("error", "Événement · " + handler.type, error.message);
      }
    }
  };
  spriteScriptRunnerRef.current = (spriteName, lifecycle) => firePreviewEvent("event-sprite-enter", spriteName, { sprites: previewSprites, scenes: previewScenes, activeSceneId: activeSceneEntryRef.current }, lifecycle);

  return (
    <div className="app-shell">
      <input ref={projectFileInput} type="file" accept=".motamii,.json,application/json" hidden onChange={importProjectFile} />
      <header className="topbar">
        <a className="brand" href="#" aria-label="Motamii Studio"><span className="brand-mark"><Blocks size={21}/></span><span>motamii<span className="brand-light"> studio</span></span></a>
        <div className="project-title"><span className="status-dot"/><input value={projectName} onChange={(e) => setProjectName(e.target.value)} aria-label="Nom du projet"/><span className="saved-label">Session temporaire</span></div>
        <div className="top-actions">
          <button className="top-button export" onClick={() => setAccountOpen(true)}><ShieldCheck size={16}/> {accountSession?.user?.email || "Compte Motamii"}</button>
          <button className="top-button export" onClick={() => projectFileInput.current?.click()}><Upload size={16}/> Importer un projet</button>
          <button className="top-button export" onClick={openFromMotamiiStorage}><Cloud size={16}/> Ouvrir stockage</button>
          <button className="top-button export" onClick={saveToMotamiiStorage}><Cloud size={16}/> Enregistrer dans Motamii</button>
          <button className="top-button export" onClick={exportProjectFile}><Download size={16}/> Sauvegarder projet</button>
          <button className="top-button export" onClick={exportHtml}><Download size={16}/> Exporter</button><button className="top-button export" onClick={exportGame} title="Générer un jeu 2D autonome"><Gamepad2 size={16}/> Exporter jeu 2D</button>
          <button className="top-button publish" onClick={() => { setRightTab("costs"); notify("La publication n’est pas encore activée. Vérifie les coûts estimés ici."); }}><Rocket size={16}/> Publier</button>
        </div>
      </header>

      {accountOpen && <div className="motamii-account-backdrop" onClick={() => setAccountOpen(false)}>
        <section className="motamii-account-panel" role="dialog" aria-modal="true" aria-labelledby="motamii-account-title" onClick={(event) => event.stopPropagation()}>
          <button className="motamii-account-close" type="button" onClick={() => setAccountOpen(false)} aria-label="Fermer">×</button>
          <div className="motamii-account-heading"><ShieldCheck size={22}/><div><h2 id="motamii-account-title">Compte Motamii</h2><p>Le même compte que Motamii Stockage.</p></div></div>
          {!supabase ? <p>La connexion commune n'est pas encore configurée sur l'hébergement de Studio. Les variables Supabase doivent être ajoutées avant de pouvoir se connecter.</p> : accountSession?.user ? <div className="motamii-account-signed">
            <p>Connecté en tant que</p><strong>{accountSession.user.email}</strong>
            <button type="button" className="top-button publish" disabled={accountBusy} onClick={signOutMotamiiAccount}>Se déconnecter</button>
          </div> : <form onSubmit={submitMotamiiAccount} className="motamii-account-form">
            <div className="motamii-account-switch">
              <button type="button" className={accountMode === "signin" ? "active" : ""} onClick={() => setAccountMode("signin")}>Se connecter</button>
              <button type="button" className={accountMode === "signup" ? "active" : ""} onClick={() => setAccountMode("signup")}>Créer un compte</button>
            </div>
            <label>E-mail<input type="email" required autoComplete="email" value={accountEmail} onChange={(event) => setAccountEmail(event.target.value)} /></label>
            <label>Mot de passe<input type="password" required minLength={6} autoComplete={accountMode === "signin" ? "current-password" : "new-password"} value={accountPassword} onChange={(event) => setAccountPassword(event.target.value)} /></label>
            <button type="submit" className="top-button publish" disabled={accountBusy}>{accountBusy ? "Patiente..." : accountMode === "signin" ? "Se connecter" : "Créer mon compte"}</button>
            <p>Si la confirmation par e-mail est activée, il faudra confirmer l'adresse avant la première connexion.</p>
          </form>}
        </section>
      </div>}
      <BlockTutorial />
      <div className="subbar">
        <nav className="motamii-main-tabs" aria-label="Navigation Motamii"><button className={tab === "blocks" && rightTab !== "sprites" && rightTab !== "costs" ? "motamii-tab-active" : ""} onClick={() => { setTab("blocks"); setRightTab("properties"); }}>Codes</button><button className={rightTab === "sprites" ? "motamii-tab-active" : ""} onClick={() => { setRightTab("sprites"); setWorkspaceView("all"); setPreviewMode("scene"); }}>Icônes d’app</button><button className={rightTab === "costs" ? "motamii-tab-active" : ""} onClick={() => setRightTab("costs")}>Paiement</button></nav>
        <div className="subbar-right"><span className="autosave"><span className="tiny-dot"/> Éditeur visuel</span><div className="workspace-view-actions" role="group" aria-label="Choisir l’espace de travail"><button type="button" className={workspaceView === "preview" ? "workspace-view-button active" : "workspace-view-button"} aria-pressed={workspaceView === "preview"} onClick={() => setWorkspaceView("preview")}>Aperçu</button><button type="button" className={workspaceView === "timeline" ? "workspace-view-button active" : "workspace-view-button"} aria-pressed={workspaceView === "timeline"} onClick={() => setWorkspaceView("timeline")}>Timeline</button><button type="button" className={workspaceView === "code" ? "workspace-view-button active" : "workspace-view-button"} aria-pressed={workspaceView === "code"} onClick={() => setWorkspaceView("code")}>Espaces de code</button><button type="button" className={workspaceView === "all" ? "workspace-view-button active workspace-view-all" : "workspace-view-button workspace-view-all"} aria-pressed={workspaceView === "all"} onClick={() => setWorkspaceView("all")}>Tout</button></div><button className="icon-button" title="Paramètres" onClick={() => notify("Paramètres du projet bientôt disponibles")}><Settings2 size={17}/></button></div>
      </div>

      {workspaceView !== "preview" && workspaceView !== "timeline" && <main className="workspace">
        <aside className="toolbox">
          <div className="panel-tabs"><button className={tab === "blocks" ? "active" : ""} onClick={() => setTab("blocks")}><Blocks size={16}/> Blocs</button><button className={tab === "extensions" ? "active" : ""} onClick={() => setTab("extensions")}><Sparkles size={16}/> Extensions</button></div>
          {tab === "blocks" ? <>
            <div className="panel-heading"><div><strong>Bibliothèque</strong><small>Glisse les blocs dans l'espace de travail</small></div><span className="count-pill">{catalog.reduce((n, c) => n + c.items.length, 0)}</span></div>
            <nav className="category-list">{catalog.map((cat) => <button key={cat.group} className={activeGroup === cat.group ? "category active-category" : "category"} onClick={() => setActiveGroup(cat.group)}><span className={`category-dot ${cat.color}`}/>{cat.group}<span className="category-count">{cat.items.length}</span></button>)}</nav>
            <div className="block-library"><div className="library-label">{activeGroup}</div>{visibleItems.map(([type, label, description, Icon]) => <button key={type} className="library-block" draggable onDragStart={(event) => { dragId.current = "new:" + type; event.dataTransfer?.setData("text/plain", "new:" + type); }} onDragEnd={() => { dragId.current = null; }} onTouchStart={(event) => { event.stopPropagation(); event.currentTarget.dataset.touchDragged = "false"; event.currentTarget.dataset.touchDragReady = "false"; clearTimeout(touchDragTimerRef.current); const target = event.currentTarget; touchDragTimerRef.current = setTimeout(() => { if (!target.isConnected) return; target.dataset.touchDragReady = "true"; dragId.current = "new:" + type; }, 350); }} onTouchMove={(event) => { if (event.currentTarget.dataset.touchDragReady !== "true" || !dragId.current?.startsWith("new:")) return; event.preventDefault(); const touch = event.touches?.[0]; const el = touch ? document.elementFromPoint(touch.clientX, touch.clientY) : null; const block = el?.closest?.("[data-block-id]"); const slot = el?.closest?.("[data-drop-parent]"); if (slot) updateDropHint({ currentTarget: slot, clientY: touch.clientY }, { parentId: slot.dataset.dropParent, slot: slot.dataset.dropSlot }); else if (block) updateDropHint({ currentTarget: block, clientY: touch.clientY }, { blockId: block.dataset.blockId }); else setDropHint(null); event.currentTarget.dataset.touchDragged = "true"; }} onTouchEnd={(event) => { clearTimeout(touchDragTimerRef.current); const source = event.currentTarget.dataset.touchDragReady === "true" ? dragId.current : null; dragId.current = null; event.currentTarget.dataset.touchDragReady = "false"; setDropHint(null); if (!source?.startsWith("new:")) return; const touch = event.changedTouches?.[0]; const el = touch ? document.elementFromPoint(touch.clientX, touch.clientY) : null; const slot = el?.closest?.("[data-drop-parent]"); const block = el?.closest?.("[data-block-id]"); if (block) { const rect = block.getBoundingClientRect(); const position = touch.clientY >= rect.top + rect.height / 2 ? "after" : "before"; addBlock(type, block.dataset.parentId || null, block.dataset.slot || "then", block.closest?.(".code-chain-column")?.dataset.chainId || activeChainId || "main", { targetId: block.dataset.blockId, position }); } else if (slot) addBlock(type, slot.dataset.dropParent, slot.dataset.dropSlot || "then"); else if (el?.closest?.(".code-chain-column")) { addBlock(type, null, "then", el.closest(".code-chain-column").dataset.chainId || activeChainId || "main"); } }} onClick={(event) => { if (event.currentTarget.dataset.touchDragged === "true") { event.currentTarget.dataset.touchDragged = "false"; return; } addBlock(type); }}><span className={`block-icon ${catalog.find(c => c.items.some(i => i[0] === type))?.color}`}><Icon size={16}/></span><span className="library-copy"><b>{label}</b><small>{description}</small></span><Plus size={15} className="add-icon"/></button>)}</div>
            <div className="toolbox-hint"><WandSparkles size={16}/><span><b>Astuce</b> Clique sur un bloc pour l'ajouter, ou fais-le glisser dans l'espace de travail.</span></div>
          </> : <div className="extensions-panel"><div className="panel-heading"><div><strong>Extensions</strong><small>Ajoute des capacités à ton projet</small></div></div>{[["Cloud & comptes","Connexion, profils, variables cloud","Aperçu et export · Supabase à configurer",Cloud],["Temps réel","Multijoueur et synchronisation","Aperçu et export · Supabase à configurer",Zap],["Web & API","Requêtes, extraction et lecture JSON","Aperçu et export de jeux",Globe2],["Média","Audio, vidéo et import de fichiers","Audio/vidéo et import de fichiers dans les exports",Layers3],["Intelligence artificielle","Génération et résumé de texte","Aperçu et export · service sécurisé à configurer",Sparkles]].map(([name, desc, status, Icon]) => <div className="extension-card" key={name}><span className="extension-icon"><Icon size={18}/></span><div><b>{name}</b><small>{desc}</small><em>{status}</em></div></div>)}</div>}
        </aside>

        <section className="editor-area">
          <div className="editor-toolbar">
            <div className="editor-title"><span className="live-dot"/><b>{activeCodeSprite.startsWith("__scene__:") ? "Codage de l’arrière-plan" : "Codage du sprite"}</b><span className="muted-count">{blocks.length} blocs</span></div>
            <div className="editor-controls">
              <button className="mini-control" onClick={() => setCanvasScale((v) => Math.max(.55, +(v - .1).toFixed(2)))} aria-label="Zoom arrière">−</button>
              <span className="canvas-zoom">{Math.round(canvasScale * 100)}%</span>
              <button className="mini-control" onClick={() => setCanvasScale((v) => Math.min(1.2, +(v + .1).toFixed(2)))} aria-label="Zoom avant">+</button>
              <button className="mini-control" onClick={() => setBlocks([])}><Trash2 size={13}/> Vider</button>
              <button className="mini-control" onClick={() => { const id = "chain-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7); setActiveChainId(id); const next = makeBlock(activeCodeSprite.startsWith("__scene__:") ? "event-scene-enter" : activeCodeSprite !== "__global__" ? "event-sprite-enter" : "event-key-down"); next.chainId = id; if (activeCodeSprite.startsWith("__scene__:")) next.sceneId = activeCodeSprite.slice("__scene__:".length); else if (activeCodeSprite !== "__global__") { if (next.type === "event-sprite-enter") next.spriteName = activeCodeSprite; else next.name = activeCodeSprite; } setBlocks((old) => [...old, next]); setSelected(next.id); }}><Plus size={13}/> Nouvelle colonne</button>
            </div>
          </div>
          <div className="sprite-workspace-picker" aria-label="Choisir le sprite ou l’arrière-plan à programmer">
            <button type="button" className={activeCodeSprite === "__global__" ? "sprite-picker-item active" : "sprite-picker-item"} onClick={() => switchCodeWorkspace("__global__")}><span className="sprite-picker-avatar">⌂</span><span>Projet global</span></button>
            {Object.values(previewScenes).map((scene) => { const workspaceKey = "__scene__:" + scene.id; return <button type="button" key={workspaceKey} className={activeCodeSprite === workspaceKey ? "sprite-picker-item active scene-picker-item" : "sprite-picker-item scene-picker-item"} onClick={() => switchCodeWorkspace(workspaceKey)} title={"Ouvrir le code de l’arrière-plan " + scene.name}><span className="sprite-picker-avatar scene-picker-avatar"><ImageIcon size={15}/></span><span>{scene.name}</span><small>{(spriteWorkspaces[workspaceKey] || (activeCodeSprite === workspaceKey ? blocks : [])).length} blocs</small></button>; })}
            {Object.values(previewSprites).map((sprite) => <button type="button" key={sprite.name} className={activeCodeSprite === sprite.name ? "sprite-picker-item active" : "sprite-picker-item"} onClick={() => switchCodeWorkspace(sprite.name)} title={"Ouvrir le code de " + sprite.name}><span className="sprite-picker-avatar">{/^(?:data:image\/|https?:\/)/i.test(String(sprite.appearance || "")) ? <img src={sprite.appearance} alt=""/> : (sprite.appearance || "🎭")}</span><span>{sprite.name}</span><small>{(spriteWorkspaces[sprite.name] || (activeCodeSprite === sprite.name ? blocks : [])).length} blocs</small></button>)}
            {Object.keys(previewSprites).length === 0 && <span className="sprite-picker-empty">Crée un sprite dans l’onglet Sprites pour ouvrir son espace de codage.</span>}
          </div>
          <div className="block-canvas" data-drop-parent="" data-drop-slot="" onDragOver={(event) => event.preventDefault()} onDrop={(event) => onDrop(event, { index: blocks.length, chainId: activeChainId || "main" })}>
            <div className="canvas-grid"/>
            {blocks.length === 0 ? <div className="empty-workspace"><span className="empty-icon"><Blocks size={28}/></span><h3>{activeCodeSprite === "__global__" ? "Espace global vide" : activeCodeSprite.startsWith("__scene__:") ? "Code de l’arrière-plan " + (previewScenes[activeCodeSprite.slice("__scene__:".length)]?.name || "") : "Code de " + activeCodeSprite}</h3><p>Crée une colonne pour commencer. Tu peux en ajouter plusieurs dans cet espace.</p><button onClick={() => addBlock("event-key-down")}><Plus size={15}/> Créer une colonne</button></div> :
              <div className="stack-columns" style={{ "--canvas-scale": canvasScale }}>{Array.from(new Set(blocks.map((block) => block.chainId || "main"))).map((chainId, columnIndex) => { const chainBlocks = blocks.filter((block) => (block.chainId || "main") === chainId); return <section data-chain-id={chainId} className={"code-chain-column" + (activeChainId === chainId ? " active-chain-column" : "")} key={chainId} onClick={() => setActiveChainId(chainId)} aria-label={`Colonne de code ${columnIndex + 1}`}><div className="chain-column-heading"><button type="button" className="chain-column-select" onClick={() => setActiveChainId(chainId)}>Colonne {columnIndex + 1} · {chainBlocks.length} blocs</button><button type="button" onClick={() => { if (window.confirm("Supprimer cette colonne et tous ses blocs ?")) { setBlocks((old) => old.filter((block) => (block.chainId || "main") !== chainId)); if (activeChainId === chainId) setActiveChainId("main"); } }} aria-label={`Supprimer la colonne ${columnIndex + 1}`} title="Supprimer cette colonne">×</button></div><div className="chain-block-stack">{chainBlocks.map((block) => renderBlock(block, blocks.indexOf(block)))}</div></section>; })}<button className="add-chain-column" onClick={() => { const id = "chain-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7); setActiveChainId(id); const next = makeBlock(activeCodeSprite.startsWith("__scene__:") ? "event-scene-enter" : activeCodeSprite !== "__global__" ? "event-sprite-enter" : "event-key-down"); next.chainId = id; if (activeCodeSprite.startsWith("__scene__:")) next.sceneId = activeCodeSprite.slice("__scene__:".length); else if (activeCodeSprite !== "__global__") { if (next.type === "event-sprite-enter") next.spriteName = activeCodeSprite; else next.name = activeCodeSprite; } setBlocks((old) => [...old, next]); setSelected(next.id); }}><Plus size={15}/> Nouvelle colonne</button></div>}
          </div>
          <div className="canvas-footer"><span>{activeCodeSprite === "__global__" ? "Scripts globaux du projet" : activeCodeSprite.startsWith("__scene__:") ? "Scripts de l’arrière-plan : " + (previewScenes[activeCodeSprite.slice("__scene__:".length)]?.name || "") : "Scripts indépendants : " + activeCodeSprite}</span><span>Zoom et défilement de la toile disponibles</span></div>
        </section>

        <aside className="right-panel">
          <div className="right-tabs"><button className={rightTab === "properties" ? "right-tab-active" : ""} onClick={() => setRightTab("properties")}><Settings2 size={15}/> Propriétés</button><button className={rightTab === "code" ? "right-tab-active" : ""} onClick={() => setRightTab("code")}><Code2 size={15}/> Code</button><button className={rightTab === "costs" ? "right-tab-active" : ""} onClick={() => setRightTab("costs")}><HardDrive size={15}/> Coûts</button><button className={rightTab === "log" ? "right-tab-active" : ""} onClick={() => setRightTab("log")}><History size={15}/> Journal</button><button className={rightTab === "sprites" ? "right-tab-active" : ""} onClick={() => setRightTab("sprites")}><Palette size={15}/> Sprites</button><button className={rightTab === "api" ? "right-tab-active" : ""} onClick={() => setRightTab("api")}><Globe2 size={15}/> API</button><button className={rightTab === "auth" ? "right-tab-active" : ""} onClick={() => setRightTab("auth")}><ShieldCheck size={15}/> Comptes</button></div>
                    {rightTab === "auth" ? <div className="api-manager-panel">
            <div className="property-heading"><div><small>APPLICATIONS EXPORTÉES</small><h3>Authentification</h3></div><span className="property-symbol"><ShieldCheck size={18}/></span></div>
            <p className="cost-intro">Prépare le fournisseur qui gérera les comptes des utilisateurs de ton application. Cette configuration est conservée uniquement pendant cette session de l’éditeur.</p>
            <label className="field-label">Fournisseur<select value={authDraft.provider} onChange={(e) => setAuthDraft((old) => ({ ...old, provider: e.target.value }))}>{getAuthProviderCatalog().map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></label>
            <label className="field-label">{getAuthProviderCatalog().find((item) => item.id === authDraft.provider)?.endpointLabel || "URL HTTPS du fournisseur"}<input type="url" value={authDraft.endpoint} onChange={(e) => setAuthDraft((old) => ({ ...old, endpoint: e.target.value }))} placeholder="https://projet.exemple.com"/></label>
            <label className="field-label">{getAuthProviderCatalog().find((item) => item.id === authDraft.provider)?.keyLabel || "Identifiant public"}<input value={authDraft.publicKey} onChange={(e) => setAuthDraft((old) => ({ ...old, publicKey: e.target.value }))} placeholder="Clé publique uniquement" autoComplete="off"/></label>
            <button className="run-button" onClick={saveAuthConfig}><ShieldCheck size={14}/> Valider la configuration</button>
            {authConfig && <div className="api-connection-card"><div><b>{getAuthProviderCatalog().find((item) => item.id === authConfig.provider)?.label}</b><code>{authConfig.endpoint}</code><small>Identifiant public configuré · aucune clé secrète enregistrée</small></div><span className="api-test-success">Validé</span></div>}
            <p className="cost-disclaimer">{getAuthProviderCatalog().find((item) => item.id === authDraft.provider)?.note}</p>
            <p className="cost-disclaimer">Les blocs de comptes, de profil et de récupération d’e-mail sont disponibles dans l’aperçu et dans les exports web et jeux avec Supabase Auth uniquement. Le profil peut enregistrer un nom affiché et une URL d’avatar HTTPS ; le fichier image doit déjà être hébergé. La récupération envoie un e-mail : la page de retour pour définir un nouveau mot de passe doit encore être configurée dans une étape ultérieure. Firebase, Clerk et les API personnalisées ne sont pas encore reliés au moteur. La configuration publique est intégrée à l’export du jeu ; la session reste en mémoire pendant son exécution et n’est pas sauvegardée par Motamii. N’utilise jamais une clé secrète ou service-role dans le navigateur.</p>
          </div> : rightTab === "api" ? <div className="api-manager-panel">
            <div className="property-heading"><div><small>CONNEXIONS RÉUTILISABLES</small><h3>Gestionnaire API</h3></div><span className="property-symbol"><Globe2 size={18}/></span></div>
            <p className="cost-intro">Enregistre les adresses de base et les en-têtes publics pour les réutiliser dans tes blocs de requête.</p>
            <div className="api-connection-form">
              <label className="field-label">Nom de la connexion<input value={apiConnectionDraft.name} onChange={(e) => setApiConnectionDraft((old) => ({ ...old, name: e.target.value }))} placeholder="Ex. Catalogue"/></label>
              <label className="field-label">Adresse de base<input type="url" value={apiConnectionDraft.baseUrl} onChange={(e) => setApiConnectionDraft((old) => ({ ...old, baseUrl: e.target.value }))} placeholder="https://api.exemple.com/v1"/></label>
              <label className="field-label">En-têtes publics (JSON)<textarea rows={4} value={apiConnectionDraft.headers} onChange={(e) => setApiConnectionDraft((old) => ({ ...old, headers: e.target.value }))}/></label>
              <button className="run-button" onClick={saveApiConnection}><Plus size={14}/> Enregistrer la connexion</button>
            </div>
            <div className="api-connection-list"><b>Mes connexions · {apiConnections.length}</b>
              {apiConnections.length ? apiConnections.map((connection) => <article className="api-connection-card" key={connection.name}><div><b>{connection.name}</b><code>{connection.baseUrl}</code><small>{Object.keys(connection.headers).length} en-tête(s) public(s)</small></div><button className="log-clear" onClick={() => removeApiConnection(connection.name)} aria-label={"Supprimer " + connection.name}><Trash2 size={14}/></button></article>) : <div className="cost-empty">Aucune connexion enregistrée pour le moment.</div>}
            </div>
            <section className="api-tester">
              <div className="property-heading"><div><small>OUTIL DE DIAGNOSTIC</small><h3>Tester une requête</h3></div><span className="property-symbol"><FlaskConical size={18}/></span></div>
              {apiConnections.length > 0 && <label className="field-label">Préremplir depuis une connexion<select defaultValue="" onChange={(e) => applyConnectionToTester(e.target.value)}><option value="">Choisir une connexion…</option>{apiConnections.map((connection) => <option key={connection.name} value={connection.name}>{connection.name}</option>)}</select></label>}
              <label className="field-label">URL complète<input type="url" value={apiTestDraft.url} onChange={(e) => setApiTestDraft((old) => ({ ...old, url: e.target.value }))} placeholder="https://api.exemple.com/v1/items"/></label>
              <label className="field-label">Méthode<select value={apiTestDraft.method} onChange={(e) => setApiTestDraft((old) => ({ ...old, method: e.target.value }))}>{["GET","POST","PUT","PATCH","DELETE"].map((method) => <option key={method}>{method}</option>)}</select></label>
              <label className="field-label">En-têtes publics (JSON)<textarea rows={3} value={apiTestDraft.headers} onChange={(e) => setApiTestDraft((old) => ({ ...old, headers: e.target.value }))}/></label>
              {!["GET","DELETE"].includes(apiTestDraft.method) && <label className="field-label">Corps de la requête<textarea rows={4} value={apiTestDraft.body} onChange={(e) => setApiTestDraft((old) => ({ ...old, body: e.target.value }))} placeholder={'{"title":"Test"}'}/></label>}
              <button className="run-button" onClick={runApiTest} disabled={apiTestBusy}><FlaskConical size={14}/>{apiTestBusy ? "Envoi en cours…" : "Envoyer la requête"}</button>
              {apiTestResult && <div className="api-test-result">
                <div className="api-test-result-head"><b>Résultat</b>{apiTestResult.error ? <span className="api-test-error">Échec</span> : <span className={apiTestResult.ok ? "api-test-success" : "api-test-error"}>{apiTestResult.status} {apiTestResult.statusText}</span>}</div>
                {apiTestResult.error ? <p>{apiTestResult.error}</p> : <><small>{apiTestResult.durationMs} ms · {apiTestResult.contentType || "Type de contenu inconnu"} · {apiTestResult.testedAt}</small><pre>{typeof apiTestResult.body === "string" ? apiTestResult.body : JSON.stringify(apiTestResult.body, null, 2)}</pre>{apiTestResult.truncated && <small>Réponse tronquée à 20 000 caractères.</small>}</>}
              </div>}
              <p className="cost-disclaimer">Délai maximum : 10 secondes. Aperçu de réponse limité à 20 000 caractères. Une API peut refuser l’accès depuis le navigateur (CORS). Aucun jeton ni secret n’est accepté.</p>
            </section>
            <p className="cost-disclaimer">Ces connexions restent uniquement dans la mémoire de cette session et ne sont pas incluses dans les fichiers du projet. Les secrets, jetons et clés privées sont refusés. Pour une API privée, il faudra un proxy serveur sécurisé.</p>
          </div> : rightTab === "costs" ? <div className="cost-panel"><div className="property-heading"><div><small>AVANT PUBLICATION</small><h3>Coûts des services</h3></div><span className="property-symbol"><HardDrive size={18}/></span></div><p className="cost-intro">Motamii repère les blocs qui nécessitent un service externe. Renseigne une consommation mensuelle et le tarif de chaque fournisseur pour obtenir une estimation.</p><div className="cost-total"><span>Total mensuel estimé</span><strong>{money(costEstimate.estimatedMonthlyTotal)}</strong><small>{costEstimate.services.length} service(s) détecté(s)</small></div>{costEstimate.services.length ? costEstimate.services.map((service) => { const definition = getCostServiceCatalog().find((item) => item.id === service.id); const usageValue = costConfig.usage?.[definition.usageKey] ?? ""; const rateValue = costConfig.rates?.[service.id]?.[definition.rateKey] ?? ""; return <div className="cost-service" key={service.id}><div className="cost-service-head"><b>{service.label}</b><span>{service.blockCount} bloc(s)</span></div><label className="field-label">Consommation estimée / mois ({service.unit})<input type="number" min="0" value={usageValue} onChange={(e) => updateCostConfig(service.id, "usage", definition.usageKey, e.target.value)} placeholder="Ex. 25000"/></label><label className="field-label">Tarif fournisseur ({costEstimate.currency})<input type="number" min="0" step="any" value={rateValue} onChange={(e) => updateCostConfig(service.id, "rates", definition.rateKey, e.target.value)} placeholder="Prix selon le fournisseur"/></label><div className="cost-line-total">{service.pricingConfigured ? <><span>Coût mensuel estimé</span><b>{money(service.monthlyCost)}</b></> : <span className="cost-missing">{!service.rateConfigured ? "Tarif fournisseur à configurer" : "Consommation mensuelle à renseigner"} — estimation incomplète</span>}</div><small className="cost-note">{service.note}</small></div>; }) : <div className="cost-empty">Aucun bloc payant ou service externe détecté dans ce projet.</div>}<p className="cost-disclaimer">{costEstimate.disclaimer} Les coûts réels peuvent varier selon l'utilisation, les offres et les frais supplémentaires du fournisseur.</p></div> : rightTab === "sprites" ? spritePanel : rightTab === "log" ? <div className="execution-log-panel"><div className="log-heading"><div><small>HISTORIQUE DE SESSION</small><h3>Journal des exécutions</h3></div><button className="log-clear" onClick={() => setExecutionLog([])} disabled={!executionLog.length}><Trash2 size={13}/> Effacer</button></div><div className="log-summary"><b>{executionLog.length}</b><span>événement(s) conservé(s) · maximum 200</span></div>{executionLog.length ? <div className="log-list">{executionLog.map((entry) => <article className="log-entry" key={entry.id}><span className={"log-status log-" + entry.level}>{entry.level === "success" ? "✓" : entry.level === "error" ? "!" : entry.level === "warning" ? "⚠" : "•"}</span><div className="log-entry-content"><div className="log-entry-meta"><b>{entry.source}</b><time>{entry.time}</time></div><p>{entry.message}</p>{entry.details && <small>{entry.details}</small>}</div></article>)}</div> : <div className="cost-empty"><History size={24}/><p>Aucune exécution enregistrée.</p><span>Clique sur « Exécuter » pour commencer à remplir le journal.</span></div>}<p className="cost-disclaimer">Le journal est temporaire : il reste disponible pendant cette session de l’éditeur et n’est pas envoyé dans le cloud.</p></div> : rightTab === "code" ? <div className="code-visualizer-panel"><div className="property-heading"><div><small>LECTURE DU PROGRAMME</small><h3>Visualisation du code</h3></div><span className="property-symbol"><Code2 size={18}/></span></div><p className="cost-intro">Vue textuelle structurée des blocs de l’espace actuellement sélectionné. Les modifications des blocs sont reflétées ici automatiquement.</p><div className="code-visualizer-meta"><b>{activeCodeSprite === "__global__" ? "Projet global" : activeCodeSprite}</b><span>{blocks.length} blocs · {new Set(blocks.map((block) => block.chainId || "main")).size} colonne(s)</span></div>{blocks.length ? Array.from(new Set(blocks.map((block) => block.chainId || "main"))).map((chainId,index) => { const chain = blocks.filter((block) => (block.chainId || "main") === chainId); return <section className="code-visualizer-chain" key={chainId}><b>Colonne {index + 1}</b><pre>{formatBlocksAsCode(chain).join("\n") || "// Aucun bloc"}</pre></section>; }) : <div className="cost-empty">Ajoute des blocs dans cet espace pour voir leur représentation ici.</div>}<p className="cost-disclaimer">Cette vue est une représentation lisible des blocs Motamii, pas encore le JavaScript final exporté.</p></div> : <>{current ? <div className="properties"><div className="property-heading"><div><small>BLOC SÉLECTIONNÉ</small><h3>{current.label}</h3></div><span className="property-symbol"><Settings2 size={18}/></span></div><label className="field-label">Remplacer le type de bloc<select aria-label="Remplacer le type de bloc" value={current.type} onChange={(e) => replaceBlockType(e.target.value)}>{catalog.map((group) => <optgroup key={group.group} label={group.group}>{group.items.map(([type, label]) => <option key={type} value={type}>{label}</option>)}</optgroup>)}</select><small className="field-help">Le bloc garde sa position, mais ses paramètres sont réinitialisés selon le nouveau type.</small></label><label className="field-label">Nom du bloc<input value={current.label} onChange={(e) => updateBlock("label", e.target.value)}/></label>{!["data-table","data-cards","cloud-variable","cloud-save","cloud-read","cloud-delete"].includes(current.type) && <label className="field-label">{["image"].includes(current.type) ? "URL de l'image" : ["click","load","condition","navigate","api","cloud-variable","cloud-save","multiplayer"].includes(current.type) ? "Valeur / paramètre" : "Contenu"}<textarea rows={3} value={current.value || ""} onChange={(e) => updateBlock("value", e.target.value)}/></label>}{["button","click"].includes(current.type) && <label className="field-label">Action au clic<input value={current.action || ""} onChange={(e) => updateBlock("action", e.target.value)}/></label>}{["variable","local-save"].includes(current.type) && <label className="field-label">Valeur initiale<input value={current.initial || ""} onChange={(e) => updateBlock("initial", e.target.value)}/></label>}
          {["room-create","room-join","room-leave","room-get-players","room-send-event","room-sync-state","room-listen"].includes(current.type) && <>
            {current.type === "room-create" && <>
              <label className="field-label">Identifiant de l’application<input value={current.appId || "mon-application"} onChange={(e) => updateBlock("appId", e.target.value)} maxLength={120}/></label>
              <label className="field-label">Nom du salon<input value={current.roomName || "Salon de jeu"} onChange={(e) => updateBlock("roomName", e.target.value)} maxLength={80}/></label>
              <label className="field-label">Nombre maximum de joueurs<input type="number" min="2" max="16" value={current.maxPlayers || "8"} onChange={(e) => updateBlock("maxPlayers", e.target.value)}/></label>
              <label className="field-label">Variable qui reçoit le salon<input value={current.roomVariable || "gameRoom"} onChange={(e) => updateBlock("roomVariable", e.target.value)}/></label>
              <label className="field-label">Variable qui reçoit le code<input value={current.codeVariable || "roomCode"} onChange={(e) => updateBlock("codeVariable", e.target.value)}/></label>
            </>}
            {current.type === "room-join" && <>
              <label className="field-label">Code d’invitation<input value={current.roomCode || ""} onChange={(e) => updateBlock("roomCode", e.target.value)} placeholder="$codeInvitation"/></label>
              <label className="field-label">Variable qui reçoit le salon<input value={current.roomVariable || "gameRoom"} onChange={(e) => updateBlock("roomVariable", e.target.value)}/></label>
            </>}
            {current.type === "room-leave" && <label className="field-label">Variable du salon à quitter<input value={current.roomId || "$gameRoom"} onChange={(e) => updateBlock("roomId", e.target.value)} placeholder="$gameRoom"/></label>}
            {["room-get-players","room-send-event","room-listen"].includes(current.type) && <label className="field-label">Salon concerné<input value={current.roomId || "$gameRoom"} onChange={(e) => updateBlock("roomId", e.target.value)} placeholder="$gameRoom"/></label>}
            {current.type === "room-get-players" && <label className="field-label">Variable de la liste des joueurs<input value={current.playersVariable || "roomPlayers"} onChange={(e) => updateBlock("playersVariable", e.target.value)}/></label>}
            {current.type === "room-sync-state" && <>
              <label className="field-label">Salon concerné<input value={current.roomId || "$gameRoom"} onChange={(e) => updateBlock("roomId", e.target.value)}/></label>
              <label className="field-label">État à partager (objet JSON ou variable)<input value={current.state || "$gameState"} onChange={(e) => updateBlock("state", e.target.value)}/></label>
              <label className="field-label">Intervalle de synchronisation (ms)<input type="number" min="50" max="2000" step="10" value={current.intervalMs ?? 100} onChange={(e) => updateBlock("intervalMs", Number(e.target.value))}/></label>
              <small>Place ce bloc dans la boucle de jeu. Il envoie au maximum un instantané toutes les 100 ms par défaut (10 fois par seconde). Intervalle autorisé : 50 à 2 000 ms.</small>
              <small>Envoie un instantané de l’état du jeu : positions, scores, niveau, objets collectés… Les autres joueurs le reçoivent avec le bloc « Écouter le salon » dans la variable remoteGameState.</small>
            </>}
            {current.type === "room-send-event" && <>
              <label className="field-label">Nom de l’événement<input value={current.eventName || ""} onChange={(e) => updateBlock("eventName", e.target.value)} maxLength={64}/></label>
              <label className="field-label">Données JSON ou variable<input value={current.payload || "{}"} onChange={(e) => updateBlock("payload", e.target.value)} placeholder='{"score":10}'/></label>
            </>}
            {current.type === "room-listen" && <>
              <label className="field-label">Variable du dernier événement<input value={current.eventVariable || "lastRoomEvent"} onChange={(e) => updateBlock("eventVariable", e.target.value)}/></label>
              <label className="field-label">Variable de la liste des joueurs<input value={current.playersVariable || "roomPlayers"} onChange={(e) => updateBlock("playersVariable", e.target.value)}/></label>
              <label className="field-label">Variable des joueurs en ligne<input value={current.presenceVariable || "roomPresence"} onChange={(e) => updateBlock("presenceVariable", e.target.value)}/></label>
              <label className="field-label">Variable de l’état reçu<input value={current.stateVariable || "remoteGameState"} onChange={(e) => updateBlock("stateVariable", e.target.value)}/></label>
              <small>Ce bloc ouvre un abonnement temps réel. Il reste actif jusqu’à la fermeture de l’abonnement ou de la session.</small>
            </>}

            <label className="field-label">Variable de statut<input value={current.statusVariable || "roomStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label>
            <small>Ces blocs nécessitent Supabase Auth et un utilisateur connecté dans l’application créée. Le propriétaire ferme le salon lorsqu’il le quitte. Les codes ne remplacent pas l’authentification.</small>
          </>}
          {["cloud-variable","cloud-save","cloud-read","cloud-delete"].includes(current.type) && <>
            <label className="field-label">Identifiant de l’application<input value={current.appId || "mon-application"} onChange={(e) => updateBlock("appId", e.target.value)} maxLength={120}/></label>
            <label className="field-label">Nom de la variable cloud<input value={current.key || current.value || ""} onChange={(e) => updateBlock("key", e.target.value)} maxLength={120}/></label>
            {["cloud-variable","cloud-save"].includes(current.type) && <label className="field-label">Valeur à enregistrer<input value={current.data ?? ""} onChange={(e) => updateBlock("data", e.target.value)} placeholder="Texte, nombre, true ou $variable"/></label>}
            {current.type === "cloud-read" && <label className="field-label">Variable qui recevra la valeur<input value={current.targetVariable || "cloudValue"} onChange={(e) => updateBlock("targetVariable", e.target.value)}/></label>}
            <label className="field-label">Variable de statut<input value={current.statusVariable || "cloudStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label>
            <small>La clé est privée à l’utilisateur connecté et à cette application. Pour lire ou écrire, configure Supabase dans l’onglet Comptes puis connecte un utilisateur. Les valeurs sont JSON ; préfixe une variable par $ pour utiliser son contenu. Aucun projet Motamii n’est enregistré ici.</small>
          </>}
          {current.type === "media-input" && <><label className="field-label">Type de média<select value={current.mediaKind || "all"} onChange={(e) => updateBlock("mediaKind", e.target.value)}><option value="all">Image, audio ou vidéo</option><option value="image">Image uniquement</option><option value="audio">Audio uniquement</option><option value="video">Vidéo uniquement</option></select></label><small>La source du fichier est enregistrée dans la variable indiquée dans « Contenu ». Le nom et le type MIME sont aussi disponibles dans les variables « {current.value || "media"}Name » et « {current.value || "media"}Type ». Limite : 10 Mo.</small></>}
          {["api-json-value","api-json-keys","api-json-to-list","api-json-stringify","api-json-display"].includes(current.type) && <>
            <label className="field-label">Variable contenant la réponse JSON<input value={current.sourceVariable || "apiResponse"} onChange={(e) => updateBlock("sourceVariable", e.target.value)}/></label>
            <label className="field-label">Chemin dans le JSON<input value={current.path ?? ""} onChange={(e) => updateBlock("path", e.target.value)} placeholder="items[0].title"/></label>
            <small>Chemin avec des points ou des index entre crochets. Laisse vide pour utiliser la réponse entière. Exemple : items[0].title.</small>
            {["api-json-value","api-json-stringify"].includes(current.type) && <label className="field-label">Variable de résultat<input value={current.targetVariable || (current.type === "api-json-value" ? "apiValue" : "apiJsonText")} onChange={(e) => updateBlock("targetVariable", e.target.value)}/></label>}
            {["api-json-keys","api-json-to-list"].includes(current.type) && <label className="field-label">Nom de la liste de destination<input value={current.targetList || (current.type === "api-json-keys" ? "apiKeys" : "apiItems")} onChange={(e) => updateBlock("targetList", e.target.value)}/></label>}
            {current.type === "api-json-display" && <small>Le contenu sélectionné sera ajouté aux sorties visibles après avoir cliqué sur Exécuter.</small>}
            {current.type === "api-json-keys" && <small>Le chemin doit désigner un objet JSON. La liste contiendra les noms de ses propriétés.</small>}
            {current.type === "api-json-to-list" && <small>Le chemin doit désigner un tableau JSON de 10 000 éléments maximum.</small>}
          </>}
          {current.type === "form-view" && <><label className="field-label">Titre du formulaire<input value={current.title || ""} onChange={(e) => updateBlock("title", e.target.value)}/></label><label className="field-label">Champs<textarea rows={7} value={current.fields || ""} onChange={(e) => updateBlock("fields", e.target.value)} placeholder={"nom|Nom|text|true|Votre nom\\ne-mail|E-mail|email|true\\nmessage|Message|textarea|false"}/><small>Un champ par ligne : nom|Libellé|type|obligatoire|placeholder. Types : text, email, number, tel, url, textarea, select, checkbox. Pour un menu select, ajoute les options séparées par ; dans une sixième colonne.</small></label><label className="field-label">Texte du bouton<input value={current.submitLabel || "Envoyer"} onChange={(e) => updateBlock("submitLabel", e.target.value)}/></label><label className="field-label">Message après envoi<input value={current.successMessage || ""} onChange={(e) => updateBlock("successMessage", e.target.value)}/></label><small>Les champs obligatoires sont vérifiés par le navigateur. Les données restent dans l’application et ne sont envoyées à aucun serveur automatiquement.</small></>}
          {["data-table","data-cards"].includes(current.type) && <><label className="field-label">Nom de la liste source<input value={current.sourceList || ""} onChange={(e) => { updateBlock("sourceList", e.target.value); updateBlock("value", e.target.value); }}/></label><label className="field-label">Titre de la vue<input value={current.title || ""} onChange={(e) => updateBlock("title", e.target.value)}/></label><label className="field-label">Champs à afficher<textarea rows={4} value={current.fields || ""} onChange={(e) => updateBlock("fields", e.target.value)} placeholder={"name=Nom\\nemail=E-mail"}/><small>Un champ par ligne ou séparé par des virgules. Format : cheminJSON=Libellé. Exemple : profile.name=Nom.</small></label><label className="field-label">Message si la liste est vide<input value={current.emptyMessage || ""} onChange={(e) => updateBlock("emptyMessage", e.target.value)}/></label>{current.type === "data-cards" && <><label className="field-label">Champ du titre<input value={current.titleField || ""} onChange={(e) => updateBlock("titleField", e.target.value)} placeholder="name"/></label><label className="field-label">Champ de description<input value={current.descriptionField || ""} onChange={(e) => updateBlock("descriptionField", e.target.value)} placeholder="description"/></label><label className="field-label">Champ URL d’image (facultatif)<input value={current.imageField || ""} onChange={(e) => updateBlock("imageField", e.target.value)} placeholder="image"/></label></>}<small>La liste est remplie par les blocs de données puis affichée après « Exécuter ». Les chemins peuvent être imbriqués (ex. profile.name).</small></>}
          {["auth-sign-up","auth-sign-in"].includes(current.type) && <><label className="field-label">E-mail ou variable<input value={current.email || ""} onChange={(e) => updateBlock("email", e.target.value)} placeholder="$email"/></label><label className="field-label">Mot de passe ou variable<input type="password" autoComplete="off" value={current.password || ""} onChange={(e) => updateBlock("password", e.target.value)} placeholder="$password"/></label><label className="field-label">Variable utilisateur<input value={current.userVariable || "authUser"} onChange={(e) => updateBlock("userVariable", e.target.value)}/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><small>Préfixe une variable par $. Le mot de passe doit provenir d’une variable (ex. $password), jamais d’un texte écrit directement dans le bloc. Il n’est pas ajouté aux sorties ni au journal.</small></>}
           {current.type === "auth-update-email" && <><label className="field-label">Nouvelle adresse e-mail ou variable<input type="email" value={current.email || ""} onChange={(e) => updateBlock("email", e.target.value)} placeholder="$newEmail"/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><small>Supabase envoie un lien de confirmation. Selon les réglages du projet, l’adresse actuelle et la nouvelle adresse peuvent toutes deux devoir être confirmées. Le changement n’est effectif qu’après confirmation.</small></>}
            {current.type === "auth-update-profile" && <><label className="field-label">Nom affiché ou variable<input value={current.displayName || ""} onChange={(e) => updateBlock("displayName", e.target.value)} placeholder="$displayName"/></label><label className="field-label">URL HTTPS de l’avatar ou variable<input value={current.avatarUrl || ""} onChange={(e) => updateBlock("avatarUrl", e.target.value)} placeholder="$avatarUrl"/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><small>Les informations sont enregistrées dans les métadonnées du compte Supabase. L’URL d’avatar doit pointer vers une image HTTPS déjà hébergée ; l’envoi de fichiers vers un stockage n’est pas encore inclus.</small></>}
          {["auth-reset-password","auth-resend-verification"].includes(current.type) && <><label className="field-label">Adresse e-mail ou variable<input value={current.email || ""} onChange={(e) => updateBlock("email", e.target.value)} placeholder="$email"/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><small>{current.type === "auth-reset-password" ? "Supabase envoie un e-mail contenant le lien de réinitialisation. Configure les URL de redirection dans Supabase." : "Supabase renvoie le lien de confirmation d’adresse e-mail. La confirmation dépend des réglages e-mail du projet Supabase."}</small></>}
          {current.type === "auth-require-user" && <><label className="field-label">Variable utilisateur<input value={current.userVariable || "authUser"} onChange={(e) => updateBlock("userVariable", e.target.value)}/></label><small>Ce bloc vérifie la session Supabase active. Les blocs placés dans CONNECTÉ ne s’exécutent que si un utilisateur est connecté ; les blocs NON CONNECTÉ servent par exemple à afficher un écran de connexion. Il protège la logique exécutée, pas une page déjà publiée côté serveur.</small></>}
           {current.type === "auth-get-profile" && <><label className="field-label">Variable utilisateur<input value={current.userVariable || "authUser"} onChange={(e) => updateBlock("userVariable", e.target.value)}/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label></>}
           {current.type === "auth-sign-out" && <label className="field-label">Variable de statut<input value={current.statusVariable || "authStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label>}
           {current.type === "api-request" && <><label className="field-label">Connexion enregistrée<select value={current.connectionName || ""} onChange={(e) => applyApiConnection(e.target.value)}><option value="">Aucune — URL directe</option>{apiConnections.map((connection) => <option key={connection.name} value={connection.name}>{connection.name}</option>)}</select></label><label className="field-label">URL de l’API<input type="url" value={current.url || ""} onChange={(e) => updateBlock("url", e.target.value)} placeholder="https://api.exemple.com/data"/></label><label className="field-label">Méthode HTTP<select value={current.method || "GET"} onChange={(e) => updateBlock("method", e.target.value)}>{["GET","POST","PUT","PATCH","DELETE"].map((method) => <option key={method} value={method}>{method}</option>)}</select></label><label className="field-label">En-têtes publics (JSON)<textarea rows={3} value={current.headers ?? "{}"} onChange={(e) => updateBlock("headers", e.target.value)} placeholder={'{"Content-Type":"application/json"}'}/></label><label className="field-label">Corps de la requête (JSON ou texte)<textarea rows={4} value={current.body || ""} onChange={(e) => updateBlock("body", e.target.value)} placeholder={'{"title":"Bonjour","completed":false}'}/></label><label className="field-label">Variable de réponse<input value={current.responseVariable || "apiResponse"} onChange={(e) => updateBlock("responseVariable", e.target.value)}/></label><label className="field-label">Variable du statut HTTP<input value={current.statusVariable || "apiStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><label className="field-label">Variable d’erreur<input value={current.errorVariable || "apiError"} onChange={(e) => updateBlock("errorVariable", e.target.value)}/></label><small>Requêtes publiques uniquement dans le navigateur. Les clés API, mots de passe et jetons doivent rester sur un serveur sécurisé. Certaines API bloquent les requêtes navigateur avec CORS.</small></>}
          {current.type === "scroll-page" && <><label className="field-label">Destination<select value={current.destination || "top"} onChange={(e) => updateBlock("destination", e.target.value)}><option value="top">Haut de page</option><option value="bottom">Bas de page</option><option value="position">Position Y</option></select></label>{current.destination === "position" && <label className="field-label">Position Y (pixels)<input type="number" min="0" max="10000000" value={current.y || "0"} onChange={(e) => updateBlock("y", e.target.value)}/></label>}<label className="field-label">Comportement<select value={current.behavior || "smooth"} onChange={(e) => updateBlock("behavior", e.target.value)}><option value="smooth">Fluide</option><option value="instant">Instantané</option></select></label></>}
          {current.type === "scroll-to-element" && <><label className="field-label">ID de l’élément HTML<input value={current.elementId || ""} onChange={(e) => updateBlock("elementId", e.target.value)} placeholder="contact"/></label><label className="field-label">Alignement<select value={current.align || "start"} onChange={(e) => updateBlock("align", e.target.value)}>{["start","center","end","nearest"].map((v) => <option key={v} value={v}>{v}</option>)}</select></label><label className="field-label">Comportement<select value={current.behavior || "smooth"} onChange={(e) => updateBlock("behavior", e.target.value)}><option value="smooth">Fluide</option><option value="instant">Instantané</option></select></label><small>L’ID doit exister dans la page exportée.</small></>}
          {["open-url","navigate-url","create-link"].includes(current.type) && <><label className="field-label">URL<input type="url" value={current.url || ""} onChange={(e) => updateBlock("url", e.target.value)} placeholder="https://example.com"/></label>{current.type === "create-link" && <label className="field-label">Texte du lien<input value={current.text || ""} onChange={(e) => updateBlock("text", e.target.value)}/></label>}{current.type !== "navigate-url" && <label className="field-label">Ouverture<select value={current.target || "blank"} onChange={(e) => updateBlock("target", e.target.value)}><option value="blank">Nouvel onglet</option><option value="same">Même onglet</option></select></label>}<small>Seules les adresses HTTP et HTTPS sont acceptées.</small></>}
          {["get-current-url","get-url-parameter"].includes(current.type) && <>{current.type === "get-url-parameter" && <label className="field-label">Nom du paramètre<input value={current.parameter || ""} onChange={(e) => updateBlock("parameter", e.target.value)} placeholder="id"/></label>}<label className="field-label">Variable résultat<input value={current.targetVariable || ""} onChange={(e) => updateBlock("targetVariable", e.target.value)}/></label></>}
          {current.type.startsWith("event-") && current.type.includes("key") && <label className="field-label">Touche (ex. Enter, Space, a)<input value={current.key || ""} onChange={(e) => updateBlock("key", e.target.value)}/><small>Laisse vide pour toutes les touches.</small></label>}
          {["audio-play","audio-stop","audio-volume","sprite-create","sprite-delete","sprite-clone","set-sprite-scene","set-sprite-image","set-sprite-size","show-sprite","hide-sprite","move-sprite","set-sprite-position","turn-sprite","set-sprite-direction","set-sprite-costume","next-sprite-costume","animate-sprite","tween-sprite","if-sprite-touching","if-sprite-grounded","keep-sprite-in-bounds","enable-sprite-physics","physics-step","jump-sprite","set-sprite-horizontal-speed"].includes(current.type) && <label className="field-label">Nom de l’objet<input value={current.name || "joueur"} onChange={(e) => updateBlock("name", e.target.value)}/></label>}
          {["scene-create","scene-switch"].includes(current.type) && <label className="field-label">Nom de la scène<input value={current.name || ""} onChange={(e) => updateBlock("name", e.target.value)}/></label>}
          {current.type === "set-sprite-scene" && <><label className="field-label">Scène de destination<select value={current.sceneId || ""} onChange={(e) => updateBlock("sceneId", e.target.value)}><option value="">Choisir une scène…</option>{Object.values(previewScenes).map((scene) => <option key={scene.id} value={scene.id} disabled={scene.id === activeSceneId}>{scene.name}{scene.id === activeSceneId ? " (scène actuelle)" : ""}</option>)}</select></label><small>Choisis une scène existante dans ton projet. Le sprite sera déplacé vers cette scène.</small></>}
          {current.type === "scene-create" && <label className="field-label">Arrière-plan initial<input type="color" value={current.background || "#ffffff"} onChange={(e) => updateBlock("background", e.target.value)}/></label>}
          {current.type === "scene-set-background" && <label className="field-label">Couleur d’arrière-plan<input type="color" value={current.background || "#ffffff"} onChange={(e) => updateBlock("background", e.target.value)}/></label>}
          {["audio-play","music-play"].includes(current.type) && <><label className="field-label">URL ou chemin du fichier audio<input value={current.src || ""} onChange={(e) => updateBlock("src", e.target.value)} placeholder="assets/son.mp3"/></label><label className="field-label">Volume (0 à 1)<input type="number" min="0" max="1" step="0.05" value={current.volume ?? "1"} onChange={(e) => updateBlock("volume", e.target.value)}/></label>{current.type === "audio-play" && <label className="field-label">Lecture en boucle<select value={current.loop ? "yes" : "no"} onChange={(e) => updateBlock("loop", e.target.value === "yes")}><option value="no">Non</option><option value="yes">Oui</option></select></label>}<small>Formats pris en charge selon le navigateur : MP3, WAV, OGG, M4A, AAC et WebM. Pour l’export, place le fichier audio au chemin indiqué à côté des fichiers du jeu.</small></>}
          {current.type === "audio-volume" && <><label className="field-label">Canal<select value={current.channel || "sound"} onChange={(e) => updateBlock("channel", e.target.value)}><option value="sound">Effet sonore</option><option value="music">Musique</option></select></label><label className="field-label">Volume (0 à 1)<input type="number" min="0" max="1" step="0.05" value={current.volume ?? "0.7"} onChange={(e) => updateBlock("volume", e.target.value)}/></label></>}
          {current.type === "audio-stop" && <small>Laisse le nom vide pour arrêter tous les effets sonores.</small>}
          {["video-play","video-pause","video-resume","video-stop","video-volume"].includes(current.type) && <label className="field-label">Nom de la vidéo<input value={current.name || "video"} onChange={(e) => updateBlock("name", e.target.value)}/></label>}
          {current.type === "video-play" && <><label className="field-label">URL ou chemin de la vidéo<input value={current.src || ""} onChange={(e) => updateBlock("src", e.target.value)} placeholder="assets/video.mp4"/></label><button className="mini-control" type="button" onClick={() => blockVideoFileInput.current?.click()}><Upload size={13}/> Importer une vidéo</button><label className="field-label">Volume (0 à 1)<input type="number" min="0" max="1" step="0.05" value={current.volume ?? "1"} onChange={(e) => updateBlock("volume", e.target.value)}/></label><label className="field-label">Lecture en boucle<select value={current.loop ? "yes" : "no"} onChange={(e) => updateBlock("loop", e.target.value === "yes")}><option value="no">Non</option><option value="yes">Oui</option></select></label><label className="field-label">Afficher les commandes<select value={current.controls === false ? "no" : "yes"} onChange={(e) => updateBlock("controls", e.target.value === "yes")}><option value="yes">Oui</option><option value="no">Non</option></select></label><small>MP4, WebM, OGV ou M4V · Import local limité à 25 Mo.</small></>}
          {current.type === "video-volume" && <label className="field-label">Volume (0 à 1)<input type="number" min="0" max="1" step="0.05" value={current.volume ?? "0.7"} onChange={(e) => updateBlock("volume", e.target.value)}/></label>}
          {["video-pause","video-resume","video-stop"].includes(current.type) && <small>La commande agit sur la vidéo qui porte ce nom. La vidéo reste affichée après la mise en pause ou l’arrêt.</small>}
          <input ref={blockVideoFileInput} type="file" accept="video/mp4,video/webm,video/ogg,video/x-m4v" onChange={importVideoIntoSelectedBlock} hidden/>
          {current.type === "set-sprite-image" && <><label className="field-label">URL ou chemin de l’image<input value={current.src || ""} onChange={(e) => updateBlock("src", e.target.value)} placeholder="assets/personnage.png"/></label><button className="mini-control" type="button" onClick={() => blockImageFileInput.current?.click()}><Upload size={13}/> Importer une image</button><small>PNG, JPG, GIF ou WebP · 5 Mo maximum pour un fichier importé.</small></>}
          {current.type === "sprite-create" && <><button className="mini-control" type="button" onClick={() => blockImageFileInput.current?.click()}><Upload size={13}/> Importer une image comme apparence</button><small>Une image importée remplace l’emoji du sprite. Formats PNG, JPG, GIF et WebP.</small></>}
          {current.type === "set-sprite-size" && <div className="bounds-fields"><label className="field-label">Largeur (px)<input type="number" min="1" max="2000" value={current.width ?? "96"} onChange={(e) => updateBlock("width", e.target.value)}/></label><label className="field-label">Hauteur (px)<input type="number" min="1" max="2000" value={current.height ?? "96"} onChange={(e) => updateBlock("height", e.target.value)}/></label></div>}
          {["show-sprite","hide-sprite"].includes(current.type) && <small>L’objet reste dans la scène et conserve sa position, sa physique et ses costumes.</small>}
          <input ref={blockImageFileInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={importImageIntoSelectedBlock} hidden/>
          {current.type === "if-sprite-touching" && <label className="field-label">Deuxième objet<input value={current.other || ""} onChange={(e) => updateBlock("other", e.target.value)}/><small>La branche SI CONTACT s’exécute si leurs zones circulaires se chevauchent.</small></label>}
           {current.type === "if-sprite-grounded" && <small>La branche AU SOL s’exécute après un atterrissage. EN L’AIR s’exécute sinon.</small>}
           {current.type === "set-sprite-horizontal-speed" && <label className="field-label">Vitesse horizontale (px/s)<input type="number" value={current.speed ?? "180"} onChange={(e) => updateBlock("speed", e.target.value)}/><small>Valeur négative : gauche. Valeur positive : droite.</small></label>}
           {current.type === "platform-create" && <><label className="field-label">Nom de la plateforme<input value={current.name || "plateforme"} onChange={(e) => updateBlock("name", e.target.value)}/></label><div className="bounds-fields"><label className="field-label">Position X<input type="number" value={current.x ?? "40"} onChange={(e) => updateBlock("x", e.target.value)}/></label><label className="field-label">Position Y<input type="number" value={current.y ?? "320"} onChange={(e) => updateBlock("y", e.target.value)}/></label><label className="field-label">Largeur<input type="number" min="1" value={current.width ?? "180"} onChange={(e) => updateBlock("width", e.target.value)}/></label><label className="field-label">Épaisseur<input type="number" min="1" value={current.height ?? "16"} onChange={(e) => updateBlock("height", e.target.value)}/></label></div><small>Les personnages atterrissent sur le dessus ; ils peuvent remonter à travers.</small></>}
          {current.type === "keep-sprite-in-bounds" && <div className="bounds-fields"><label className="field-label">X minimum<input type="number" value={current.minX ?? "0"} onChange={(e) => updateBlock("minX", e.target.value)}/></label><label className="field-label">X maximum<input type="number" value={current.maxX ?? "600"} onChange={(e) => updateBlock("maxX", e.target.value)}/></label><label className="field-label">Y minimum<input type="number" value={current.minY ?? "0"} onChange={(e) => updateBlock("minY", e.target.value)}/></label><label className="field-label">Y maximum<input type="number" value={current.maxY ?? "400"} onChange={(e) => updateBlock("maxY", e.target.value)}/></label></div>}
          {current.type === "enable-sprite-physics" && <><label className="field-label">Vitesse horizontale initiale (px/s)<input type="number" value={current.vx ?? "0"} onChange={(e) => updateBlock("vx", e.target.value)}/></label><label className="field-label">Vitesse verticale initiale (px/s)<input type="number" value={current.vy ?? "0"} onChange={(e) => updateBlock("vy", e.target.value)}/></label><label className="field-label">Gravité (px/s²)<input type="number" min="0" max="5000" value={current.gravity ?? "900"} onChange={(e) => updateBlock("gravity", e.target.value)}/></label><label className="field-label">Rebond (0 à 1)<input type="number" min="0" max="1" step="0.05" value={current.bounce ?? "0.5"} onChange={(e) => updateBlock("bounce", e.target.value)}/></label></>}
          {current.type === "physics-step" && <><label className="field-label">Durée du pas (ms, 1 à 100)<input type="number" min="1" max="100" step="any" value={current.deltaMs ?? "16.67"} onChange={(e) => updateBlock("deltaMs", e.target.value)}/></label><div className="bounds-fields"><label className="field-label">X minimum<input type="number" value={current.minX ?? "0"} onChange={(e) => updateBlock("minX", e.target.value)}/></label><label className="field-label">X maximum<input type="number" value={current.maxX ?? "600"} onChange={(e) => updateBlock("maxX", e.target.value)}/></label><label className="field-label">Y minimum<input type="number" value={current.minY ?? "0"} onChange={(e) => updateBlock("minY", e.target.value)}/></label><label className="field-label">Y maximum<input type="number" value={current.maxY ?? "400"} onChange={(e) => updateBlock("maxY", e.target.value)}/></label></div><small>Place ce bloc dans une répétition pour simuler plusieurs images du jeu.</small></>}
          {current.type === "jump-sprite" && <label className="field-label">Force du saut (px/s)<input type="number" min="1" max="3000" value={current.force ?? "420"} onChange={(e) => updateBlock("force", e.target.value)}/></label>}
          {current.type === "sprite-create" && <><label className="field-label">Rayon de collision (pixels)<input type="number" min="1" max="500" value={current.radius ?? "20"} onChange={(e) => updateBlock("radius", e.target.value)}/></label><label className="field-label">Apparence (emoji ou texte)<input value={current.appearance || "⭐"} onChange={(e) => updateBlock("appearance", e.target.value)}/></label><label className="field-label">Position X<input type="number" value={current.x ?? "80"} onChange={(e) => updateBlock("x", e.target.value)}/></label><label className="field-label">Position Y<input type="number" value={current.y ?? "80"} onChange={(e) => updateBlock("y", e.target.value)}/></label></>}{current.type === "sprite-clone" && <><label className="field-label">Nom du nouveau clone<input value={current.cloneName || ""} onChange={(e) => updateBlock("cloneName", e.target.value)}/></label><div className="bounds-fields"><label className="field-label">Décalage X<input type="number" value={current.offsetX ?? "24"} onChange={(e) => updateBlock("offsetX", e.target.value)}/></label><label className="field-label">Décalage Y<input type="number" value={current.offsetY ?? "24"} onChange={(e) => updateBlock("offsetY", e.target.value)}/></label></div><small>Le clone reprend les costumes, l’apparence, la physique et la scène de l’objet source. Un suffixe est ajouté si le nom existe déjà.</small></>}
          {current.type === "move-sprite" && <label className="field-label">Distance (pixels)<input type="number" value={current.distance ?? "20"} onChange={(e) => updateBlock("distance", e.target.value)}/></label>}
          {current.type === "set-sprite-position" && <><label className="field-label">Position X<input type="number" value={current.x ?? "100"} onChange={(e) => updateBlock("x", e.target.value)}/></label><label className="field-label">Position Y<input type="number" value={current.y ?? "100"} onChange={(e) => updateBlock("y", e.target.value)}/></label></>}
          {["turn-sprite","set-sprite-direction"].includes(current.type) && <label className="field-label">Angle (degrés)<input type="number" value={current.degrees ?? "15"} onChange={(e) => updateBlock("degrees", e.target.value)}/></label>}
          {current.type === "tween-sprite" && <div className="keyframe-editor"><div className="property-subheading"><b>Timeline des images clés</b><small>Chaque image décrit une cible. Les étapes sont jouées dans l’ordre.</small></div><div className="keyframe-preview"><div className="keyframe-preview-stage"><div className="keyframe-preview-grid"/><span className="keyframe-preview-sprite" style={{ left: Math.max(3, Math.min(97, keyframePreviewPosition.x / Math.max(1, worldSize.width) * 100)) + "%", top: Math.max(5, Math.min(95, keyframePreviewPosition.y / Math.max(1, worldSize.height) * 100)) + "%", transform: "translate(-50%, -50%) rotate(" + keyframePreviewPosition.degrees + "deg)" }}>{current.previewAppearance || "★"}</span></div><div className="keyframe-preview-controls"><button type="button" className="mini-control" onClick={() => { if (keyframePreviewTime >= keyframeTotalDuration) setKeyframePreviewTime(0); setKeyframePreviewPlaying((playing) => !playing); }} disabled={!keyframeFrames.length}>{keyframePreviewPlaying ? <Pause size={12}/> : <Play size={12}/>} {keyframePreviewPlaying ? "Pause" : "Lire"}</button><button type="button" className="mini-control" onClick={() => { setKeyframePreviewPlaying(false); setKeyframePreviewTime(0); }}>Début</button><span>{(keyframePreviewTime / 1000).toFixed(2)} s / {(keyframeTotalDuration / 1000).toFixed(2)} s</span></div><input className="keyframe-preview-scrubber" aria-label="Position de lecture de la séquence" type="range" min="0" max={Math.max(1, keyframeTotalDuration)} step="10" value={Math.min(keyframePreviewTime, keyframeTotalDuration)} onChange={(event) => { setKeyframePreviewPlaying(false); setKeyframePreviewTime(Number(event.target.value)); }}/><div className="keyframe-ruler">{keyframeFrames.map((frame, index) => { const before = keyframeFrames.slice(0, index).reduce((sum, item) => sum + (Number(item.duration) || 600), 0); return <button type="button" key={index} style={{ left: (keyframeTotalDuration ? before / keyframeTotalDuration * 100 : 0) + "%" }} title={"Aller à l’image " + (index + 1)} onClick={() => { setKeyframePreviewPlaying(false); setKeyframePreviewTime(before); }}>{index + 1}</button>; })}</div></div><div className="keyframe-track" aria-label="Séquence d’images clés">{(current.keyframes || []).map((frame, index) => <section className="keyframe-card" key={index}><header className="keyframe-card-heading"><b>Image {index + 1}</b><div className="keyframe-card-actions"><button type="button" className="mini-control" aria-label={"Monter l’image " + (index + 1)} disabled={index === 0} onClick={() => moveKeyframe(index, -1)}>↑</button><button type="button" className="mini-control" aria-label={"Descendre l’image " + (index + 1)} disabled={index === (current.keyframes || []).length - 1} onClick={() => moveKeyframe(index, 1)}>↓</button><button type="button" className="mini-control danger" aria-label={"Supprimer l’image " + (index + 1)} disabled={(current.keyframes || []).length <= 1} onClick={() => removeKeyframe(index)}><Trash2 size={12}/></button></div></header><div className="bounds-fields"><label className="field-label">X (px)<input type="number" value={frame.x ?? ""} placeholder="—" onChange={(e) => updateKeyframe(index, "x", e.target.value)}/></label><label className="field-label">Y (px)<input type="number" value={frame.y ?? ""} placeholder="—" onChange={(e) => updateKeyframe(index, "y", e.target.value)}/></label><label className="field-label">Largeur<input type="number" min="1" max="2000" value={frame.width ?? ""} placeholder="—" onChange={(e) => updateKeyframe(index, "width", e.target.value)}/></label><label className="field-label">Hauteur<input type="number" min="1" max="2000" value={frame.height ?? ""} placeholder="—" onChange={(e) => updateKeyframe(index, "height", e.target.value)}/></label><label className="field-label">Rotation (°)<input type="number" value={frame.degrees ?? ""} placeholder="—" onChange={(e) => updateKeyframe(index, "degrees", e.target.value)}/></label></div><div className="bounds-fields"><label className="field-label">Durée (ms)<input type="number" min="40" max="10000" step="10" value={frame.duration ?? "600"} onChange={(e) => updateKeyframe(index, "duration", e.target.value)}/></label><label className="field-label">Transition<select value={frame.easing || "linear"} onChange={(e) => updateKeyframe(index, "easing", e.target.value)}><option value="linear">Linéaire</option><option value="ease-in">Démarrage doux</option><option value="ease-out">Arrêt doux</option><option value="ease-in-out">Doux des deux côtés</option></select></label></div></section>)}</div><button type="button" className="mini-control keyframe-add" disabled={(current.keyframes || []).length >= 30} onClick={addKeyframe}><Plus size={13}/> Ajouter une image clé</button><small>Les champs laissés vides conservent la valeur précédente. De 1 à 30 images clés, 40 à 10 000 ms par étape.</small></div>}
          {current.type.startsWith("event-") && <small>Ce déclencheur s’active après avoir cliqué sur Exécuter. Son script s’exécute dans l’aperçu.</small>}
          {current.type === "change-variable" && <label className="field-label">Quantité à ajouter / retirer<input value={current.amount || ""} onChange={(e) => updateBlock("amount", e.target.value)}/></label>}
          {current.type === "list-add" && <label className="field-label">Élément à ajouter<input value={current.item || ""} onChange={(e) => updateBlock("item", e.target.value)}/><small>Écris $nomVariable pour utiliser la valeur d’une variable.</small></label>}
          {current.type === "list-remove" && <label className="field-label">Index de l’élément (commence à 0)<input type="number" min="0" value={current.index ?? "0"} onChange={(e) => updateBlock("index", e.target.value)}/></label>}
          {["ai-generate", "ai-summarize"].includes(current.type) && <div className="ai-block-settings"><div className="ai-block-intro"><Sparkles size={16}/><span>Ce bloc utilise le service IA sécurisé de Motamii. Connecte un compte Supabase ; les requêtes sont authentifiées et limitées. La consigne et le texte envoyé sont transmis au fournisseur IA : ne saisis jamais de mot de passe, de donnée personnelle ou de clé secrète.</span></div><label className="field-label">Adresse du service IA<input type="url" value={current.endpoint || ""} onChange={(e) => updateBlock("endpoint", e.target.value)} placeholder="https://motamii.vercel.app/api/ai"/></label><label className="field-label">Consigne<input value={current.prompt || ""} onChange={(e) => updateBlock("prompt", e.target.value)} placeholder="Écris une histoire courte…"/></label><label className="field-label">Instructions système (facultatif)<textarea rows="3" value={current.systemPrompt || ""} onChange={(e) => updateBlock("systemPrompt", e.target.value)}/></label><div className="bounds-fields"><label className="field-label">Modèle demandé<input value={current.model || "default"} onChange={(e) => updateBlock("model", e.target.value)}/></label><label className="field-label">Créativité (0 à 1)<input type="number" min="0" max="1" step="0.1" value={current.temperature ?? "0.7"} onChange={(e) => updateBlock("temperature", e.target.value)}/></label></div><label className="field-label">Variable de réponse<input value={current.responseVariable || "aiResponse"} onChange={(e) => updateBlock("responseVariable", e.target.value)}/></label><label className="field-label">Variable de statut<input value={current.statusVariable || "aiStatus"} onChange={(e) => updateBlock("statusVariable", e.target.value)}/></label><label className="field-label">Variable d’erreur<input value={current.errorVariable || "aiError"} onChange={(e) => updateBlock("errorVariable", e.target.value)}/></label><small>Configure la clé privée uniquement sur ton serveur, jamais dans Motamii ni dans un projet exporté. Sans service connecté, le bloc signale une erreur claire.</small></div>}
          {current.type === "generate-phone-number" && <small>Crée un numéro de démonstration au format +999 XXX XXX XXX. Il est fictif et ne peut pas recevoir d’appels ou de SMS.</small>}{current.type === "generate-email-address" && <><label className="field-label">Préfixe de l’adresse<input value={current.prefix || "utilisateur"} onChange={(e) => updateBlock("prefix", e.target.value)} maxLength={24}/></label><small>Crée une adresse de test sur example.invalid. Elle ne correspond à aucune boîte e-mail réelle et ne peut pas recevoir de messages.</small></>}{current.type === "text-input" && <><label className="field-label">Question affichée<input value={current.prompt || ""} onChange={(e) => updateBlock("prompt", e.target.value)}/></label><label className="field-label">Type de saisie<select value={current.inputKind || "text"} onChange={(e) => updateBlock("inputKind", e.target.value)}><option value="text">Texte</option><option value="number">Nombre</option><option value="password">Mot de passe</option></select></label></>}
          {current.type === "text-concat" && <><label className="field-label">Première valeur<input value={current.first || ""} onChange={(e) => updateBlock("first", e.target.value)}/></label><label className="field-label">Deuxième valeur<input value={current.second || ""} onChange={(e) => updateBlock("second", e.target.value)}/></label></>}
          {["text-length","text-replace","text-split"].includes(current.type) && <label className="field-label">Texte source<input value={current.source || ""} onChange={(e) => updateBlock("source", e.target.value)}/></label>}
          {current.type === "text-replace" && <><label className="field-label">Texte à rechercher<input value={current.search || ""} onChange={(e) => updateBlock("search", e.target.value)}/></label><label className="field-label">Remplacement<input value={current.replacement || ""} onChange={(e) => updateBlock("replacement", e.target.value)}/></label></>}
          {current.type === "text-split" && <label className="field-label">Séparateur<input value={current.separator ?? ","} onChange={(e) => updateBlock("separator", e.target.value)}/></label>}
          {["text-input","text-concat","text-length","text-replace","text-split"].includes(current.type) && <small>Résultat enregistré dans la variable indiquée dans « Contenu ». Préfixe une variable par $ pour la lire.</small>}{current.type === "image" && <label className="field-label">Texte alternatif<input value={current.alt || ""} onChange={(e) => updateBlock("alt", e.target.value)}/></label>}<div className="property-note"><Sparkles size={15}/><span>Les modifications sont visibles dans l'aperçu dès que le bloc est pris en charge.</span></div><button className="delete-property" onClick={() => removeBlock(current.id)}><Trash2 size={15}/> Supprimer ce bloc</button></div> : <div className="no-selection"><Settings2 size={24}/><b>Aucun bloc sélectionné</b><span>Sélectionne un bloc pour modifier ses propriétés.</span></div>}
          <div className="right-bottom"><div className="mini-section-title">PROJET</div><div className="project-info"><span>Type</span><b>{projectType === "site" ? "Site web" : projectType === "app" ? "Application" : "Jeu"}</b></div><div className="project-info"><span>Blocs utilisés</span><b>{blocks.length}</b></div><div className="project-info"><span>Stockage</span><b><HardDrive size={13}/> Local</b></div></div></>}
        </aside>
      </main>}

      {(workspaceView === "all" || workspaceView === "timeline") && <section className="global-timeline-panel">
        <div className="global-timeline-heading"><div><b>Timeline globale</b><small>Vue synchronisée des animations, costumes et sons du projet</small></div><div className="global-timeline-transport"><button type="button" className="mini-control timeline-add-sequence" onClick={() => addBlock("tween-sprite")}><Plus size={12}/> Créer une séquence</button><button type="button" className="mini-control" onClick={() => { if (runControllerRef.current) stopProject(); setGlobalTimelineTime(0); setGlobalTimelinePlaying(false); }}>Début</button><button type="button" className="mini-control" disabled={!globalTimelineTracks.length && !runControllerRef.current} onClick={handleTimelinePlayback}>{runControllerRef.current ? (projectPaused ? <Play size={12}/> : <Pause size={12}/>) : <Play size={12}/>} {runControllerRef.current ? (projectPaused && playbackClockRef.current && Math.abs(globalTimelineTime - playbackClockRef.current.elapsed()) > 30 ? "Lire depuis ici" : projectPaused ? "Reprendre" : "Pause") : globalTimelineTime > 0 ? "Lire depuis ici" : "Lire le projet"}</button><button type="button" className="mini-control" disabled={!runControllerRef.current} onClick={stopProject}>Arrêter</button><label className="timeline-speed-control" title="Vitesse de lecture"><span>Vitesse</span><select className="mini-control" aria-label="Vitesse de lecture du projet" value={globalPlaybackRate} onChange={(event) => changePlaybackRate(event.target.value)}><option value="0.5">0,5×</option><option value="0.75">0,75×</option><option value="1">1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option><option value="2">2×</option></select></label><button type="button" className="mini-control" disabled={!selectedTimelineClipIds.length} onClick={() => setSelectedTimelineClipIds([])}>Désélectionner</button><span>{selectedTimelineClipIds.length ? selectedTimelineClipIds.length + " sélectionnée(s) · " : ""}{(globalTimelineTime / 1000).toFixed(2)} s</span></div></div>
        {globalTimelineTracks.length ? <><div className="global-timeline-scrub"><input aria-label="Curseur de navigation visuelle de la timeline globale" type="range" min="0" max={globalTimelineDuration} step="10" disabled={Boolean(runControllerRef.current) && !projectPaused} value={Math.min(globalTimelineTime, globalTimelineDuration)} onChange={(event) => { setGlobalTimelinePlaying(false); setGlobalTimelineTime(Number(event.target.value)); }}/><div className="global-timeline-ruler">{Array.from({ length: Math.floor(globalTimelineDuration / 1000) + 1 }, (_, index) => <span key={index} style={{ left: (index * 1000 / globalTimelineDuration * 100) + "%" }}>{index}s</span>)}</div></div><div className="global-timeline-tracks">{globalTimelineTracks.map((track) => <div className="global-timeline-row" key={track.id}><div className="global-timeline-track-name"><span className={"global-track-icon " + track.kind}>{track.kind === "audio" ? <Volume2 size={12}/> : track.kind === "motion" ? <Move size={12}/> : track.kind === "scene" ? <Layers3 size={12}/> : <ImageIcon size={12}/>}</span><b>{track.name}</b></div><div className="global-timeline-lane" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            event.preventDefault();
            const raw = event.dataTransfer?.getData("text/motamii-timeline");
            if (!raw) return;
            let payload;
            try { payload = JSON.parse(raw); } catch { payload = { ids: [raw], anchorId: raw }; }
            const allClips = globalTimelineTracks.flatMap((item) => item.clips);
            const anchor = allClips.find((item) => item.id === payload.anchorId);
            const moving = (payload.ids || [payload.anchorId]).map((id) => allClips.find((item) => item.id === id)).filter(Boolean);
            if (!anchor || !moving.length) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const targetStart = Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * globalTimelineDuration / 10) * 10;
            const delta = targetStart - anchor.start;
            moving.forEach((clip) => updateTimelineClip(clip, { start: Math.max(0, clip.start + delta) }));
          }}><div className="global-timeline-playhead" style={{ left: (globalTimelineTime / globalTimelineDuration * 100) + "%" }}/>{track.clips.map((clip) => <div key={clip.id} className="global-timeline-clip-wrap" style={{ left: (clip.start / globalTimelineDuration * 100) + "%", width: Math.max(2.5, clip.duration / globalTimelineDuration * 100) + "%" }}><button type="button" draggable className={"global-timeline-clip " + clip.kind + (selectedTimelineClipIds.includes(clip.id) ? " selected" : "")} title={clip.label + " · " + clip.duration + " ms · glisser pour déplacer"} onDragStart={(event) => { const ids = selectedTimelineClipIds.includes(clip.id) ? selectedTimelineClipIds : [clip.id]; event.dataTransfer?.setData("text/motamii-timeline", JSON.stringify({ ids, anchorId: clip.id })); event.dataTransfer.effectAllowed = "move"; }} onPointerDown={(event) => { if (event.pointerType !== "touch") return; event.preventDefault(); const ids = selectedTimelineClipIds.includes(clip.id) ? selectedTimelineClipIds : [clip.id]; const allClips = globalTimelineTracks.flatMap((item) => item.clips); const moving = ids.map((id) => allClips.find((item) => item.id === id)).filter(Boolean); const lane = event.currentTarget.closest(".global-timeline-lane"); timelineTouchDragRef.current = { pointerId: event.pointerId, anchorId: clip.id, startX: event.clientX, laneWidth: lane?.getBoundingClientRect().width || 1, duration: globalTimelineDuration, moving }; event.currentTarget.setPointerCapture?.(event.pointerId); }} onPointerUp={(event) => { const drag = timelineTouchDragRef.current; if (!drag || drag.pointerId !== event.pointerId) return; const delta = Math.round(((event.clientX - drag.startX) / drag.laneWidth * drag.duration) / 10) * 10; drag.moving.forEach((item) => updateTimelineClip(item, { start: Math.max(0, item.start + delta) })); timelineTouchDragRef.current = null; }} onPointerCancel={() => { timelineTouchDragRef.current = null; }} onClick={(event) => { setGlobalTimelinePlaying(false); setGlobalTimelineTime(clip.start); setSelected(clip.blockId); setSelectedTimelineClipIds((old) => event.shiftKey || event.metaKey || event.ctrlKey ? (old.includes(clip.id) ? old.filter((id) => id !== clip.id) : [...old, clip.id]) : [clip.id]); }}>{clip.label}</button><span className="global-timeline-clip-tools"><button type="button" className="timeline-select-handle" title="Ajouter ou retirer de la sélection" aria-label={"Sélectionner " + clip.label} aria-pressed={selectedTimelineClipIds.includes(clip.id)} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setSelectedTimelineClipIds((old) => old.includes(clip.id) ? old.filter((id) => id !== clip.id) : [...old, clip.id]); }}>✓</button><button type="button" className="timeline-resize-handle" title="Redimensionner la durée en faisant glisser" aria-label={"Redimensionner la durée de " + clip.label} onPointerDown={(event) => { event.preventDefault(); event.stopPropagation(); timelineResizeRef.current = { pointerId: event.pointerId, clip, startX: event.clientX, startDuration: clip.duration, laneWidth: event.currentTarget.closest(".global-timeline-lane")?.getBoundingClientRect().width || 1, totalDuration: globalTimelineDuration }; event.currentTarget.setPointerCapture?.(event.pointerId); }} onPointerUp={(event) => { const drag = timelineResizeRef.current; if (!drag || drag.pointerId !== event.pointerId) return; const delta = (event.clientX - drag.startX) / drag.laneWidth * drag.totalDuration; updateTimelineClip(drag.clip, { duration: Math.round((drag.startDuration + delta) / 10) * 10 }); timelineResizeRef.current = null; }} onPointerCancel={() => { timelineResizeRef.current = null; }}>↔</button><button type="button" title="Décaler de 100 ms vers le début" aria-label={"Décaler " + clip.label + " vers le début"} disabled={clip.start <= 0} onClick={() => updateTimelineClip(clip, { start: Math.max(0, clip.start - 100) })}>‹</button><button type="button" title="Décaler de 100 ms vers la fin" aria-label={"Décaler " + clip.label + " vers la fin"} onClick={() => updateTimelineClip(clip, { start: clip.start + 100 })}>›</button><button type="button" title="Raccourcir de 100 ms" aria-label={"Raccourcir " + clip.label + " de 100 millisecondes"} disabled={clip.duration <= (clip.kind === "costume" ? 40 : clip.kind === "motion" ? 40 : 100)} onClick={() => updateTimelineClip(clip, { duration: clip.duration - 100 })}>−</button><button type="button" title="Allonger de 100 ms" aria-label={"Allonger " + clip.label + " de 100 millisecondes"} disabled={clip.duration >= (clip.kind === "costume" ? 5000 : clip.kind === "video" ? 600000 : 10000)} onClick={() => updateTimelineClip(clip, { duration: clip.duration + 100 })}>+</button></span></div>)}</div></div>)}</div><div className="timeline-preview-status"><span><Layers3 size={13}/> Scène à cet instant : <b>{previewScenes[timelinePreviewState.activeSceneId]?.name || timelinePreviewState.activeSceneId}</b></span><span><Volume2 size={13}/> {timelinePreviewState.activeAudio.length ? timelinePreviewState.activeAudio.map((cue) => cue.name).join(" · ") : "Aucun son actif à cet instant"}</span><span><Video size={13}/> {timelinePreviewState.activeVideos?.length ? timelinePreviewState.activeVideos.map((cue) => cue.name).join(" · ") : "Aucune vidéo active à cet instant"}</span>{timelinePreviewState.activeAudio.filter((cue) => cue.src).map((cue) => <audio key={cue.id} controls preload="none" src={cue.src} aria-label={"Écouter " + cue.name}/>)}</div><small className="global-timeline-note">Les pistes regroupent les blocs du projet. Les sons ne se lancent pas pendant le déplacement manuel du curseur : utilise « Écouter » pour tester un son ou « Lire le projet » pour entendre la séquence complète.</small></> : <div className="global-timeline-empty">Ajoute des blocs « Séquence d’animation », des costumes associés à un sprite ou des blocs audio pour remplir cette timeline.</div>}
      </section>}

      {(workspaceView === "all" || workspaceView === "preview") && <section className={workspaceView === "preview" ? "preview-section preview-section-focused" : "preview-section"}>
        <div className="preview-head"><div className="preview-label"><Eye size={16}/><b>Fenêtre du résultat</b><span className="preview-live">APERÇU EN DIRECT</span></div><div className="preview-actions"><button type="button" className={device === "desktop" ? "device device-choice active-device" : "device device-choice"} onClick={() => setDevice("desktop")} title="Afficher l’aperçu en format ordinateur" aria-label="Mode ordinateur" aria-pressed={device === "desktop"}><Globe2 size={15}/><span>Ordinateur</span></button><button type="button" className={device === "mobile" ? "device device-choice active-device" : "device device-choice"} onClick={() => setDevice("mobile")} title="Afficher l’aperçu en format téléphone" aria-label="Mode téléphone" aria-pressed={device === "mobile"}><Smartphone size={15}/><span>Téléphone</span></button>{device === "mobile" && <><button type="button" className={showMobileMovement ? "device-choice mobile-control-toggle active-device" : "device-choice mobile-control-toggle"} onClick={() => setShowMobileMovement((value) => !value)} aria-pressed={showMobileMovement} title="Afficher ou masquer les flèches de déplacement">Déplacement {showMobileMovement ? "✓" : "—"}</button><button type="button" className={showMobileJump ? "device-choice mobile-control-toggle active-device" : "device-choice mobile-control-toggle"} onClick={() => setShowMobileJump((value) => !value)} aria-pressed={showMobileJump} title="Afficher ou masquer le bouton de saut">Saut {showMobileJump ? "✓" : "—"}</button></>}<button className={physicsRunning ? "mini-control physics-toggle-active" : "mini-control physics-toggle"} onClick={() => setPhysicsRunning((running) => !running)} title={physicsRunning ? "Arrêter la simulation physique" : "Simuler la physique"}>{physicsRunning ? <Pause size={13}/> : <Play size={13}/>} Simuler</button>{runControllerRef.current && <button className="mini-control" onClick={toggleProjectPause}>{projectPaused ? <Play size={13}/> : <Pause size={13}/>} {projectPaused ? "Reprendre" : "Pause"}</button>}<button className="mini-control" disabled={!runControllerRef.current} onClick={stopProject}><X size={13}/> Arrêter</button><button className="run-button" onClick={() => runProject()}><Play size={14} fill="currentColor"/> Exécuter</button></div></div>
        <div className="preview-mode-tabs" role="tablist" aria-label="Mode de prévisualisation"><button type="button" className={previewMode === "scene" ? "active" : ""} onClick={() => setPreviewMode("scene")}><ImageIcon size={14}/> Scène & sprites</button><button type="button" className={previewMode === "page" ? "active" : ""} onClick={() => setPreviewMode("page")}><Globe2 size={14}/> Page du site</button><button type="button" className={previewMode === "runtime" ? "active" : ""} onClick={() => setPreviewMode("runtime")}><Play size={14}/> Exécution</button></div>
        <div className="preview-stage" tabIndex={0} onKeyDown={handleGameKeyDown} onKeyUp={handleGameKeyUp} onBlur={releaseGameKeys}>
          <div className="scene-toolbar"><button className="mini-control" onClick={exportLevel} title="Exporter les scènes, sprites et plateformes en JSON"><Download size={13}/> Exporter niveau</button><button className="mini-control" onClick={() => levelFileInput.current?.click()} title="Importer un fichier de niveau JSON"><Upload size={13}/> Importer niveau</button><input ref={levelFileInput} type="file" accept=".json,application/json" onChange={importLevel} hidden/><button className={levelEditMode ? "level-edit-toggle active" : "level-edit-toggle"} onClick={() => { setLevelEditMode((old) => !old); setLevelTool("select"); setSelectedLevelItem(null); levelDrag.current = null; setPhysicsRunning(false); }}>{levelEditMode ? "Terminer l’édition" : "Éditer le niveau"}</button>{levelEditMode && <><label>Outil <select aria-label="Outil de niveau" value={levelTool} onChange={(event) => setLevelTool(event.target.value)}><option value="select">Sélectionner / déplacer</option><option value="platform">Placer une plateforme</option></select></label>{selectedLevelItem && <><span className="level-selection-label">{selectedLevelItem.type === "platform" ? "Plateforme" : "Sprite"} : {selectedLevelItem.name}</span>{selectedLevelItem.type === "sprite" && <button type="button" onClick={cloneSelectedSprite} title="Créer une copie de ce sprite"><Layers3 size={13}/> Cloner le sprite</button>}{selectedLevelItem.type === "platform" && <><label>Largeur <input aria-label="Largeur de la plateforme sélectionnée" type="number" min="10" max="2000" value={previewPlatforms[selectedLevelItem.name]?.width || 180} onChange={(event) => resizeSelectedPlatform("width", event.target.value)}/></label><label>Hauteur <input aria-label="Hauteur de la plateforme sélectionnée" type="number" min="10" max="2000" value={previewPlatforms[selectedLevelItem.name]?.height || 20} onChange={(event) => resizeSelectedPlatform("height", event.target.value)}/></label></>}<button onClick={deleteSelectedLevelItem}>Supprimer</button></>}</>}<label>Carte <input aria-label="Largeur de la carte" type="number" min="640" max="10000" step="100" value={worldSize.width} onChange={(event) => setWorldSize((old) => ({ ...old, width: Math.min(10000, Math.max(640, Number(event.target.value) || 640)) }))}/><span>×</span><input aria-label="Hauteur de la carte" type="number" min="420" max="10000" step="100" value={worldSize.height} onChange={(event) => setWorldSize((old) => ({ ...old, height: Math.min(10000, Math.max(420, Number(event.target.value) || 420)) }))}/></label><label>Personnage <select aria-label="Personnage contrôlé" value={controlledSpriteName || Object.values(previewSprites).find((sprite) => sprite?.physics && (sprite.sceneId || "scene-1") === activeSceneId)?.name || ""} onChange={(event) => { pressedGameKeys.current.clear(); setControlledSpriteName(event.target.value); }}><option value="">Automatique</option>{Object.values(previewSprites).filter((sprite) => sprite?.physics && (sprite.sceneId || "scene-1") === activeSceneId).map((sprite) => <option key={sprite.name} value={sprite.name}>{sprite.name}</option>)}</select></label><span className="game-key-hint">← → / A D : bouger · Espace : sauter</span><label>Parallaxe <select aria-label="Style de parallaxe" value={parallaxPreset} onChange={(event) => setParallaxPreset(event.target.value)}><option value="none">Désactivée</option><option value="forest">Forêt</option><option value="sunset">Coucher de soleil</option></select></label><label>Scène active <select value={activeSceneId} onChange={(e) => { setGlobalTimelinePlaying(false); setGlobalTimelineTime(0); setActiveSceneId(e.target.value); switchCodeWorkspace("__scene__:" + e.target.value); }}>{Object.values(previewScenes).map((scene) => <option key={scene.id} value={scene.id}>{scene.name}</option>)}</select></label><label>Fond de cette scène <input aria-label="Couleur de fond de cette scène" type="color" value={previewScenes[activeSceneId]?.background || "#ffffff"} onChange={(e) => setPreviewScenes((old) => ({ ...old, [activeSceneId]: { ...old[activeSceneId], background: e.target.value } }))}/></label><label className="scene-background-import"><ImageIcon size={13}/> Image de fond de cette scène<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 8 * 1024 * 1024) { notify("Image trop volumineuse (8 Mo maximum)."); event.target.value = ""; return; } const reader = new FileReader(); reader.onload = () => setPreviewScenes((old) => ({ ...old, [activeSceneId]: { ...old[activeSceneId], backgroundImage: String(reader.result) } })); reader.onerror = () => notify("Impossible de lire cette image."); reader.readAsDataURL(file); event.target.value = ""; }}/></label>{previewScenes[activeSceneId]?.backgroundImage && <button type="button" className="scene-background-remove" onClick={() => setPreviewScenes((old) => ({ ...old, [activeSceneId]: { ...old[activeSceneId], backgroundImage: "" } }))}>Retirer l’image de fond</button>}<button onClick={() => { const name = window.prompt("Nom de la nouvelle scène :"); if (!name?.trim()) return; if (Object.values(previewScenes).some((scene) => scene.name.toLowerCase() === name.trim().toLowerCase())) { notify("Une scène porte déjà ce nom."); return; } const id = name.trim(); setPreviewScenes((old) => ({ ...old, [id]: { id, name: name.trim(), background: "#dceeff" } })); setActiveSceneId(id); switchCodeWorkspace("__scene__:" + id); }}>+ Nouvelle scène</button></div>
          <div className={`preview-browser ${device === "mobile" ? "mobile-preview" : ""}`}><div className="browser-bar"><div className="browser-dots"><i/><i/><i/></div><div className="browser-address"><span><Globe2 size={11}/></span> aperçu.motamii.local</div><span className="browser-more">•••</span></div><div className="game-camera-viewport" ref={cameraViewportRef} style={{ backgroundColor: previewScenes[displayedPreviewSceneId]?.background || "#ffffff", backgroundImage: previewScenes[displayedPreviewSceneId]?.backgroundImage ? "url(" + previewScenes[displayedPreviewSceneId].backgroundImage + ")" : undefined, backgroundSize: "cover", backgroundPosition: "center", backgroundRepeat: "no-repeat" }}>{parallaxLayers.map((layer) => { const offset = getParallaxOffset(cameraOffset, layer.speed); return <div key={layer.id} className={"game-parallax-layer parallax-" + layer.shape} aria-hidden="true" style={{ opacity: layer.opacity, backgroundImage: layer.shape === "mountains" ? "radial-gradient(ellipse 36% 75% at 18% 100%, " + layer.color + " 98%, transparent 100%), radial-gradient(ellipse 42% 85% at 68% 100%, " + layer.color + " 98%, transparent 100%)" : "radial-gradient(ellipse 32% 55% at 18% 100%, " + layer.color + " 98%, transparent 100%), radial-gradient(ellipse 40% 72% at 62% 100%, " + layer.color + " 98%, transparent 100%), radial-gradient(ellipse 28% 48% at 92% 100%, " + layer.color + " 98%, transparent 100%)", backgroundPosition: (-offset.x) + "px " + (-offset.y) + "px" }} />; })}<div className={"site-preview game-world-layer" + (levelEditMode ? " level-edit-active" : "")} style={{ background: "transparent", width: previewMode === "page" ? "100%" : worldSize.width, height: previewMode === "page" ? "auto" : worldSize.height, minHeight: previewMode === "page" ? 420 : undefined, maxWidth: "none", margin: 0, transform: previewMode === "page" ? "none" : "translate(" + (-cameraOffset.x) + "px, " + (-cameraOffset.y) + "px)", zoom: previewMode === "page" ? 1 : scenePreviewScale }} tabIndex={0} onClick={(event) => { event.currentTarget.focus(); if (!levelEditMode) firePreviewEvent("event-click"); }} onDoubleClick={() => { if (!levelEditMode) firePreviewEvent("event-double-click"); }} onPointerDown={handleLevelPointerDown} onPointerMove={moveLevelItem} onPointerUp={finishLevelItemDrag} onPointerCancel={finishLevelItemDrag}>{blocks.map((b) => {
          if (b.type === "form-view") { try { const fields = parseFormFields(b.fields || ""); return <section className="motamii-form-view" key={b.id}><h2>{b.title || "Formulaire"}</h2><form className="motamii-form" onSubmit={(event) => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); setRunMessage((b.successMessage || "Formulaire envoyé.") + " " + JSON.stringify(values)); event.currentTarget.reset(); }}><>{fields.map((field) => <label className="motamii-form-field" key={field.name}><span>{field.label}{field.required ? " *" : ""}</span>{field.type === "textarea" ? <textarea name={field.name} placeholder={field.placeholder} required={field.required}/> : field.type === "select" ? <select name={field.name} required={field.required}>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : field.type === "checkbox" ? <input name={field.name} type="checkbox" required={field.required}/> : <input name={field.name} type={field.type} placeholder={field.placeholder} required={field.required} step={field.type === "number" ? "any" : undefined}/>}</label>)}</><button className="site-button" type="submit">{b.submitLabel || "Envoyer"}</button></form></section>; } catch (error) { return <div className="preview-placeholder" key={b.id}>Formulaire à configurer : {error.message}</div>; } }
          if (b.type === "heading") return <h1 key={b.id}>{b.value}</h1>;
          if (b.type === "text") return <p key={b.id}>{b.value}</p>;
          if (b.type === "button") return <button key={b.id} className="site-button" onClick={() => setRunMessage(b.action || "Bonjour !")}>{b.value}</button>;
          if (b.type === "image") return <img key={b.id} src={b.value} alt={b.alt || ""} onError={(e) => { e.currentTarget.style.display = "none"; }}/>;
          if (b.type === "section") return <section className="site-section" key={b.id}><h2>{b.value}</h2></section>;
          if (["data-table","data-cards"].includes(b.type)) { try { return <div key={b.id} dangerouslySetInnerHTML={{ __html: renderDataViewHtml(b, previewLists[b.sourceList] || []) }}/>; } catch (error) { return <div className="preview-placeholder" key={b.id}>Vue de données à configurer : {error.message}</div>; } }
          if (["cloud-variable","cloud-save","multiplayer","api"].includes(b.type)) return <div className="preview-placeholder" key={b.id}><Cloud size={14}/>{b.label} : extension à connecter</div>;
          return null;
        })}{Object.values(previewPlatforms).filter((platform) => previewMode !== "page" && (platform.sceneId || "scene-1") === displayedPreviewSceneId).map((platform) => <div key={platform.name} className={"motamii-preview-platform" + (selectedLevelItem?.type === "platform" && selectedLevelItem.name === platform.name ? " level-item-selected" : "")} title={platform.name} onPointerDown={(event) => startLevelItemDrag(event, "platform", platform.name)} style={{ left: platform.x, top: platform.y, width: platform.width, height: platform.height, pointerEvents: levelEditMode ? "auto" : "none", cursor: levelEditMode ? "move" : "default" }}/>) }{Object.values(displayedPreviewSprites).filter((sprite) => previewMode !== "page" && (sprite.sceneId || "scene-1") === displayedPreviewSceneId).map((sprite) => <div key={sprite.name} className={"motamii-preview-sprite" + (selectedLevelItem?.type === "sprite" && selectedLevelItem.name === sprite.name ? " level-item-selected" : "")} title={sprite.name} onPointerDown={(event) => startLevelItemDrag(event, "sprite", sprite.name)} style={{ left: sprite.x, top: sprite.y, width: sprite.width || Math.max(24, (sprite.radius || 20) * 2), height: sprite.height || Math.max(24, (sprite.radius || 20) * 2), visibility: sprite.visible === false ? "hidden" : "visible", pointerEvents: levelEditMode ? "auto" : "none", cursor: levelEditMode ? "move" : "default", transform: "translate(-50%, -50%) rotate(" + sprite.direction + "deg)" }}>{/^(?:data:image\/|https?:\/\/|(?:\.\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:png|jpe?g|gif|webp)(?:[?#][^\s]*)?$)/i.test(String(sprite.appearance || "")) ? <img src={sprite.appearance} alt={sprite.name} className="preview-costume-image"/> : sprite.appearance}</div>)}{remoteRoomSprites.flatMap((player) => player.sprites.filter((sprite) => previewMode !== "page" && (sprite.sceneId || "scene-1") === activeSceneId && sprite.visible !== false).map((sprite) => <div key={player.id + "-" + sprite.name} className={"motamii-remote-sprite" + (["idle","walk","run","jump"].includes(String(sprite.animation || sprite.animationState || "").toLowerCase()) ? " remote-animation-" + String(sprite.animation || sprite.animationState).toLowerCase() : "")} title={player.label + " · " + sprite.name + (sprite.animation || sprite.animationState ? " · " + (sprite.animation || sprite.animationState) : "")} style={{ left: Number(sprite.x) || 0, top: Number(sprite.y) || 0, width: sprite.width || Math.max(24, (sprite.radius || 20) * 2), height: sprite.height || Math.max(24, (sprite.radius || 20) * 2), transform: "translate(-50%, -50%) rotate(" + (Number(sprite.direction) || 0) + "deg)" }}>{/^(?:data:image\/|https?:\/\/)/i.test(String(sprite.appearance || "")) ? <img src={sprite.appearance} alt={player.label} className="preview-costume-image"/> : (sprite.appearance || "👤")}</div>))}{previewMode !== "scene" && blocks.every(b => !["heading","text","button","image","section","sprite-create","data-table","data-cards"].includes(b.type)) && <div className="preview-empty">Ajoute des blocs de contenu pour construire ta page.</div>}</div>
           {onlineRoomPlayers.length > 0 && <aside className="room-presence-overlay" aria-label="Joueurs actuellement en ligne">
             <div className="room-presence-heading"><span className="room-presence-pulse"/><b>{onlineRoomPlayers.length} en ligne</b></div>
             <div className="room-presence-list">{onlineRoomPlayers.slice(0, 6).map((player, index) => {
               const id = String(player.user_id || player.presence_key || "joueur");
               const label = player.display_name || player.username || ("Joueur " + id.slice(-4));
               return <div className="room-presence-player" key={id + "-" + index}><span className="room-presence-avatar">{String(label).trim().slice(0,1).toUpperCase() || "J"}</span><span>{label}</span><i/></div>;
             })}{onlineRoomPlayers.length > 6 && <small>+{onlineRoomPlayers.length - 6} autres joueurs</small>}</div>
           </aside>}
           {!levelEditMode && device === "mobile" && (showMobileMovement || showMobileJump) && <div className="mobile-game-controls" aria-label="Commandes tactiles du jeu">
             {showMobileMovement && <div className="mobile-game-directions">
               <button type="button" aria-label="Aller à gauche" onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); handleVirtualGameKeyDown("a", event); }} onPointerUp={(event) => handleVirtualGameKeyUp("a", event)} onPointerCancel={(event) => handleVirtualGameKeyUp("a", event)} onLostPointerCapture={(event) => { if (pressedGameKeys.current.has("a")) handleVirtualGameKeyUp("a", event); }}>←</button>
               <button type="button" aria-label="Aller à droite" onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); handleVirtualGameKeyDown("d", event); }} onPointerUp={(event) => handleVirtualGameKeyUp("d", event)} onPointerCancel={(event) => handleVirtualGameKeyUp("d", event)} onLostPointerCapture={(event) => { if (pressedGameKeys.current.has("d")) handleVirtualGameKeyUp("d", event); }}>→</button>
             </div>}
             {showMobileJump && <button type="button" className="mobile-game-jump" aria-label="Sauter" onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); handleVirtualGameKeyDown(" ", event); }} onPointerUp={(event) => handleVirtualGameKeyUp(" ", event)} onPointerCancel={(event) => handleVirtualGameKeyUp(" ", event)} onLostPointerCapture={(event) => { if (pressedGameKeys.current.has(" ")) handleVirtualGameKeyUp(" ", event); }}>SAUT</button>}
           </div>}
         </div></div></div>
        {previewMode === "runtime" && <section className="preview-execution-console"><div className="execution-console-heading"><div><b>Console d’exécution</b><small>{runControllerRef.current ? (projectPaused ? "Programme en pause" : "Programme en cours") : runMessage || "Prêt à exécuter le programme"}</small></div><div className="execution-console-actions"><button type="button" className="mini-control" onClick={() => runProject()}><Play size={12}/> Lancer</button><button type="button" className="mini-control" onClick={() => setExecutionLog([])}><Trash2 size={12}/> Effacer</button></div></div><div className="execution-console-log">{executionLog.length ? executionLog.slice(0,80).reverse().map((entry,index) => <div className={"execution-console-entry " + (entry.level || "info")} key={(entry.id || entry.time || "log") + "-" + index}><time>{entry.time || ""}</time><span>{entry.level === "error" ? "ERREUR" : entry.level === "warning" ? "ATTENTION" : entry.level === "success" ? "OK" : "INFO"}</span><b>{entry.source || "Programme"}</b><p>{entry.message || ""}</p>{entry.details && <small>{entry.details}</small>}</div>) : <div className="execution-console-empty">Aucun message pour le moment. Clique sur « Lancer » pour exécuter ton programme.</div>}</div>{runMessage && <div className="execution-console-status">{runMessage}</div>}</section>}
        {mediaPreview && <div className="media-preview-result"><div className="media-preview-meta"><b>{mediaPreview.name}</b><span>{mediaPreview.type}</span></div>{mediaPreview.type.startsWith("image/") ? <img src={mediaPreview.dataUrl} alt={mediaPreview.name}/> : mediaPreview.type.startsWith("video/") ? <video src={mediaPreview.dataUrl} controls playsInline/> : <audio src={mediaPreview.dataUrl} controls/>}</div>}
        {runMessage && <div className="run-message"><span>{runMessage}</span><button onClick={() => setRunMessage("")}><X size={13}/></button></div>}
        {pendingInput?.kind === "media" && <div className="input-dialog-backdrop">
          <div className="input-dialog" role="dialog" aria-modal="true" aria-labelledby="media-input-title">
            <div className="input-dialog-heading"><b id="media-input-title">Choisir un fichier média</b><button type="button" className="input-dialog-close" aria-label="Annuler l’import" onClick={cancelProjectInput}><X size={16}/></button></div>
            <p className="media-input-help">Images, sons et vidéos · 10 Mo maximum · fichier conservé localement.</p>
            <label className="input-dialog-label">Fichier
              <input autoFocus type="file" accept={pendingInput.mediaKind === "all" ? "image/*,audio/*,video/*" : pendingInput.mediaKind + "/*"} onChange={handleProjectMediaFile}/>
            </label>
            <div className="input-dialog-actions"><button type="button" className="mini-control" onClick={cancelProjectInput}>Annuler</button></div>
          </div>
        </div>}
        {pendingInput && pendingInput.kind !== "media" && <div className="input-dialog-backdrop">
          <form className="input-dialog" role="dialog" aria-modal="true" aria-labelledby="project-input-title" onSubmit={submitProjectInput}>
            <div className="input-dialog-heading"><b id="project-input-title">{pendingInput.prompt || (pendingInput.kind === "number" ? "Saisis un nombre" : "Saisis un texte")}</b><button type="button" className="input-dialog-close" aria-label="Annuler la saisie" onClick={cancelProjectInput}><X size={16}/></button></div>
            <label className="input-dialog-label">{pendingInput.kind === "number" ? "Nombre" : "Réponse"}
              <input autoFocus type={pendingInput.kind === "number" ? "number" : "text"} inputMode={pendingInput.kind === "number" ? "decimal" : "text"} step={pendingInput.kind === "number" ? "any" : undefined} value={inputValue} onChange={(event) => setInputValue(event.target.value)} placeholder={pendingInput.kind === "number" ? "Ex. 12,5" : "Ta réponse"} required/>
            </label>
            <div className="input-dialog-actions"><button type="button" className="mini-control" onClick={cancelProjectInput}>Annuler</button><button type="submit" className="run-button">Valider</button></div>
          </form>
        </div>}
      </section>}
      {toast && <div className="toast"><span className="toast-check">✓</span>{toast}</div>}
      <footer className="statusbar"><span><span className="status-green"/> Motamii Studio <span className="version">v0.1.0 · Prototype</span></span><span>Conçu pour créer sans coder <Sparkles size={13}/></span></footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
