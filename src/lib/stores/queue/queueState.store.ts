import { writable, get } from "svelte/store";
import { invoke } from "@tauri-apps/api/core";
import type { QueueTrack } from "../../types/db/queue/QueueTrack";
import type { QueueState } from "#lib/types/db/queue/QueueState";
import { profilSelector } from "../profil/profil.store";
import { player } from "../player/player.store";
import type { AudioFile } from "#lib/types/db/audioFile/AudioFile";
import { orderForPlayback } from "#lib/mapper/queue/mapQueueTrack";

// L'ID du profil par défaut (tu pourras le rendre dynamique plus tard)
let currentProfilId = 1;

// 2. L'ÉCOUTEUR AUTONOME : Dès que le profil change, on met à jour la variable
// ET on recharge la file d'attente automatiquement !
profilSelector.subscribe((profil) => {
    const newId = profil.profilSelected?.id ?? 1;
    
    // Si l'ID a vraiment changé (pour éviter de recharger pour rien au démarrage)
    if (newId !== currentProfilId) {
        currentProfilId = newId;
        queueState.init(); // Le store se met à jour tout seul comme un grand !
    }
});

// L'état de base quand la file est vide
const defaultState: QueueState = {
    currentIndex: -1,
    tracks: [],
    isShuffled: false,
    repeatMode: "off",
};

export type OrderMode = "normal" | "shuffle" | "most_played";

const queueStateWritable = writable<QueueState>(defaultState);
const orderModeWritable = writable<OrderMode>("normal");

export const orderMode = {
    subscribe: orderModeWritable.subscribe,
};

// Ordre original des pistes avant shuffle / most_played (null = ordre normal)
let originalTracks: QueueTrack[] | null = null;

function buildDedupeKey(track: Pick<QueueTrack, "path">): string {
    return track.path.replace(/\\/g, "/").toLowerCase();
}

// ─── Écriture de la file en base, en retrait du chemin de lecture ───
//
// La file vit d'abord en mémoire ; SQLite ne sert qu'à la retrouver au
// prochain démarrage. Toute une bibliothèque, c'est 5,8 Mo à transférer et
// 77 ms d'écriture : l'attendre retarderait le son à chaque clic. Les
// écritures se suivent donc à la queue leu leu, et seule la dernière compte.
let numeroEcriture = 0;
let ecritures: Promise<void> = Promise.resolve();

function enregistrerFile(liste: QueueTrack[], currentIndex: number) {
    const numero = ++numeroEcriture;

    ecritures = ecritures.then(async () => {
        if (numero !== numeroEcriture) return;
        try {
            await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: liste });
            await invoke('update_queue_state_index', { profilId: currentProfilId, currentIndex });
        } catch (err) {
            console.error("❌ Erreur SQLite lors du chargement de la file :", err);
        }
    });
}

// Fisher-Yates shuffle — mélange en place, O(n)
function shuffleArray<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/** Index qui suit selon la répétition, en sautant les pistes `skip` ; -1 en fin de file. */
export function followingIndex(qs: QueueState, skip: (track: QueueTrack) => boolean = () => false): number {
    const total = qs.tracks.length;
    if (total === 0) return -1;
    if (qs.repeatMode === "one") return qs.currentIndex;
    let index = qs.currentIndex;
    for (let step = 0; step < total; step++) {
        index += 1;
        if (index >= total) {
            if (qs.repeatMode !== "all") return -1;
            index = 0;
        }
        if (!skip(qs.tracks[index])) return index;
    }
    return -1;
}

export const queueState = {
    subscribe: queueStateWritable.subscribe,

    // 1. Initialisation (à appeler dans le onMount de ton layout principal)
    init: async () => {
        try {
            // On demande à Rust de lire SQLite
            const stateFromDb = await invoke<QueueState>('get_queue', { profilId: currentProfilId });

            queueStateWritable.set(stateFromDb);
            orderModeWritable.set(stateFromDb.isShuffled ? "shuffle" : "normal");
        } catch (err) {
            console.error("❌ Impossible de charger la file d'attente :", err);
            queueStateWritable.set(defaultState); // Fallback propre
        }
    },

    //2a Ajouter un morceau en début de liste
    addTrack: async (trackData: Omit<QueueTrack, 'queueId' | 'profilId' | 'position'>) => {
        const qs = get(queueStateWritable);
        
        // 1. On calcule l'index d'insertion (juste après la piste actuelle, ou 0 si rien n'est lu)
        const insertIndex = qs.currentIndex > -1 ? qs.currentIndex + 1 : 0;
        
        // 2. On prépare la nouvelle piste
        const newTrack: QueueTrack = {
            ...trackData,
            queueId: crypto.randomUUID(),
            profilId: currentProfilId,
            position: insertIndex,
        };

        // 3. La magie JS : on coupe le tableau en deux, on insère, et on décale les positions
        const newTracks = [
            ...qs.tracks.slice(0, insertIndex),
            newTrack,
            // Pour toutes les pistes qui suivent, on doit faire +1 sur leur position
            ...qs.tracks.slice(insertIndex).map(t => ({ ...t, position: t.position + 1 }))
        ];

        // 4. Mise à jour instantanée de l'interface Svelte
        queueStateWritable.update((state) => ({ ...state, tracks: newTracks }));

        // 5. Envoi à SQLite
        try {
            await invoke('replace_queue_tracks', { 
                profilId: currentProfilId, 
                payload: newTracks 
            });
        } catch (err) {
            console.error("❌ Erreur SQLite lors de l'insertion 'Lire ensuite' :", err);
        }
    },

    //2b Ajouter un morceau en fin de liste
    enqueue: async (trackData: Omit<QueueTrack, 'queueId' | 'profilId' | 'position'>) => {
        const currentState = get(queueStateWritable);
        const position = currentState.tracks.length; // Il se met à la fin
        
        const newTrack: QueueTrack = {
            ...trackData,
            queueId: crypto.randomUUID(), // L'ID unique pour Svelte et SQLite !
            profilId: currentProfilId,
            position,
        };

        // Mise à jour visuelle instantanée
        queueStateWritable.update((qs) => ({ ...qs, tracks: [...qs.tracks, newTrack] }));

        // Envoi silencieux à la base de données
        try {
            await invoke('add_queue_track', { profilId: currentProfilId, payload: newTrack });
        } catch (err) {
            console.error("❌ Erreur SQLite lors de l'ajout :", err);
        }
    },

    // 3. Supprimer un morceau par son ID unique
    removeTrack: async (queueId: string) => {
        queueStateWritable.update((qs) => {
            const newTracks = qs.tracks.filter((t) => t.queueId !== queueId);
            return { ...qs, tracks: newTracks };
        });

        try {
            await invoke('remove_queue_track', { profilId: currentProfilId, queueId });
        } catch (err) {
            console.error("❌ Erreur SQLite lors de la suppression :", err);
        }
    },
    // Retire les pistes dont le chemin correspond (serveur ou bibliothèque distante supprimés).
    dropTracks: (gone: (path: string) => boolean) => {
        const qs = get(queueStateWritable);
        if (!qs.tracks.some((t) => gone(t.path))) return;
        const playingId = qs.tracks[qs.currentIndex]?.queueId;
        const tracks = qs.tracks.filter((t) => !gone(t.path)).map((t, position) => ({ ...t, position }));
        const currentIndex = playingId ? tracks.findIndex((t) => t.queueId === playingId) : -1;
        if (originalTracks) originalTracks = originalTracks.filter((t) => !gone(t.path));
        queueStateWritable.update((state) => ({ ...state, tracks, currentIndex }));
        enregistrerFile(tracks, currentIndex);
    },
    // Réorganiser la file (Drag & Drop)
    reorderTracks: async (fromIndex: number, toIndex: number) => {
        const qs = get(queueStateWritable);

        // Sécurité de base
        if (fromIndex < 0 || fromIndex >= qs.tracks.length || toIndex < 0 || toIndex >= qs.tracks.length) {
            return; 
        }

        // 1. On mémorise l'ID de la piste en cours de lecture pour ne pas la perdre
        const playingTrackId = qs.currentIndex > -1 ? qs.tracks[qs.currentIndex].queueId : null;

        // 2. On clone le tableau et on déplace l'élément (La méthode JS classique)
        const newTracks = [...qs.tracks];
        const [movedTrack] = newTracks.splice(fromIndex, 1); // On retire la piste
        newTracks.splice(toIndex, 0, movedTrack);            // On l'insère à sa nouvelle place

        // 3. On met à jour la propriété 'position' de TOUTES les pistes
        const finalizedTracks = newTracks.map((t, index) => ({ ...t, position: index }));

        // 4. On retrouve le nouvel index de la piste en cours de lecture
        const newCurrentIndex = playingTrackId 
            ? finalizedTracks.findIndex(t => t.queueId === playingTrackId)
            : qs.currentIndex;

        // 5. Mise à jour instantanée de Svelte (Optimistic UI)
        queueStateWritable.update((state) => ({ 
            ...state, 
            tracks: finalizedTracks,
            currentIndex: newCurrentIndex
        }));

        // 6. Sauvegarde en tâche de fond
        try {
            // On écrase toute la liste dans SQLite
            await invoke('replace_queue_tracks', { 
                profilId: currentProfilId, 
                payload: finalizedTracks 
            });

            // Si l'index de lecture a bougé suite au drag & drop, on met à jour la DB !
            if (newCurrentIndex !== qs.currentIndex) {
                await invoke('update_queue_state_index', { 
                    profilId: currentProfilId, 
                    currentIndex: newCurrentIndex 
                });
            }
        } catch (err) {
            console.error("❌ Erreur SQLite lors du drag & drop :", err);
        }
    },
    // Retirer tout ce qui suit le morceau en cours (il continue de jouer).
    clearUpcoming: async () => {
        const qs = get(queueStateWritable);
        if (qs.currentIndex < 0) return;
        const gardees = qs.tracks.slice(0, qs.currentIndex + 1);
        queueStateWritable.update((state) => ({ ...state, tracks: gardees }));
        try {
            await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: gardees });
        } catch (err) {
            console.error("❌ Erreur SQLite lors du vidage de la suite :", err);
        }
    },
    // Remplace uniquement Up Next sans interrompre le morceau en cours.
    replaceUpcoming: async (incoming: Omit<QueueTrack, "queueId" | "profilId" | "position">[]): Promise<number> => {
        const qs = get(queueStateWritable);
        const prefix = qs.currentIndex >= 0 ? qs.tracks.slice(0, qs.currentIndex + 1) : [];
        const playingKey = qs.currentIndex >= 0 && qs.tracks[qs.currentIndex]
            ? buildDedupeKey(qs.tracks[qs.currentIndex])
            : null;

        const seen = new Set<string>();
        if (playingKey) seen.add(playingKey);

        const nextTracks: QueueTrack[] = [];
        for (const item of incoming) {
            const key = buildDedupeKey(item);
            if (seen.has(key)) continue;
            seen.add(key);
            nextTracks.push({
                ...item,
                queueId: crypto.randomUUID(),
                profilId: currentProfilId,
                position: prefix.length + nextTracks.length,
            });
        }

        const finalized = [...prefix, ...nextTracks];
        if (originalTracks) {
            originalTracks = finalized.map((t, i) => ({ ...t, position: i }));
        }
        queueStateWritable.update((state) => ({ ...state, tracks: finalized }));
        enregistrerFile(finalized, qs.currentIndex);
        return nextTracks.length;
    },
    // Ajoute à la fin d'Up Next sans doublons ni interruption de lecture.
    appendUpcoming: async (incoming: Omit<QueueTrack, "queueId" | "profilId" | "position">[]): Promise<number> => {
        const qs = get(queueStateWritable);
        const seen = new Set(qs.tracks.map(buildDedupeKey));

        const added: QueueTrack[] = [];
        for (const item of incoming) {
            const key = buildDedupeKey(item);
            if (seen.has(key)) continue;
            seen.add(key);
            added.push({
                ...item,
                queueId: crypto.randomUUID(),
                profilId: currentProfilId,
                position: qs.tracks.length + added.length,
            });
        }
        if (added.length === 0) return 0;

        const finalized = [...qs.tracks, ...added];
        if (originalTracks) {
            originalTracks = [...originalTracks, ...added.map((t, i) => ({ ...t, position: originalTracks!.length + i }))];
        }
        queueStateWritable.update((state) => ({ ...state, tracks: finalized }));
        enregistrerFile(finalized, qs.currentIndex);
        return added.length;
    },
    // 4. Vider toute la file
    clear: async () => {
        originalTracks = null;
        orderModeWritable.set("normal");
        queueStateWritable.set(defaultState);
        try {
            await invoke('clear_queue', { profilId: currentProfilId });
        } catch (err) {
            console.error("❌ Erreur SQLite lors du clear :", err);
        }
    },

    // 5. Gérer la lecture (Remplace ton ancien setNowPlaying)
    setCurrentIndex: async (index: number) => {
        queueStateWritable.update((qs) => ({ ...qs, currentIndex: index }));
        
        try {
            await invoke('update_queue_state_index', { profilId: currentProfilId, currentIndex: index });
        } catch (err) {
            console.error("❌ Erreur SQLite lors de la mise à jour de l'index :", err);
        }
    },
    /** Passe au morceau suivant ; `false` en fin de file (rien après, sans répétition). */
    // En shuffle la liste est déjà mélangée : on avance simplement. `skip` écarte les pistes injouables.
    next: async (skip?: (track: QueueTrack) => boolean): Promise<boolean> => {
        const nextIndex = followingIndex(get(queueStateWritable), skip);
        if (nextIndex < 0) return false;
        await queueState.setCurrentIndex(nextIndex);
        return true;
    },
    previous: async () => {
        const qs = get(queueStateWritable);
        const total = qs.tracks.length;

        if (total === 0) return;

        // Shuffle ou pas, on recule simplement de -1
        // (en shuffle la liste est déjà mélangée)
        let prevIndex = qs.currentIndex - 1;

        if (prevIndex < 0) {
            if (qs.repeatMode === "all") {
                prevIndex = total - 1;
            } else {
                prevIndex = 0;
            }
        }

        await queueState.setCurrentIndex(prevIndex);
    },
    // --- Modes d'ordre : Normal → Shuffle → Most Played (sans interrompre la lecture) ---
    setOrderMode: async (mode: OrderMode, playCounts?: Map<string, number>) => {
        const qs = get(queueStateWritable);
        const currentMode = get(orderModeWritable);
        const splitAt = qs.currentIndex >= 0 ? qs.currentIndex + 1 : 0;
        const prefix = qs.tracks.slice(0, splitAt);
        const upcoming = qs.tracks.slice(splitAt);
        const currentTrackId = qs.currentIndex > -1 ? qs.tracks[qs.currentIndex]?.queueId : null;

        if (mode === "normal") {
            let finalized: QueueTrack[];
            let newIndex = qs.currentIndex;

            if (originalTracks && originalTracks.length > 0) {
                const upcomingIds = new Set(upcoming.map((t) => t.queueId));
                const restoredUpcoming = originalTracks
                    .filter((t) => upcomingIds.has(t.queueId))
                    .map((t) => upcoming.find((u) => u.queueId === t.queueId) ?? t);
                // Preserve any newly appended tracks not yet in originalTracks
                const restoredSet = new Set(restoredUpcoming.map((t) => t.queueId));
                const extras = upcoming.filter((t) => !restoredSet.has(t.queueId));
                finalized = [...prefix, ...restoredUpcoming, ...extras].map((t, i) => ({ ...t, position: i }));
                newIndex = currentTrackId ? finalized.findIndex((t) => t.queueId === currentTrackId) : qs.currentIndex;
            } else {
                finalized = qs.tracks.map((t, i) => ({ ...t, position: i }));
            }

            originalTracks = null;
            orderModeWritable.set("normal");
            queueStateWritable.update((s) => ({
                ...s,
                tracks: finalized,
                currentIndex: newIndex >= 0 ? newIndex : qs.currentIndex,
                isShuffled: false,
            }));

            try {
                await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: finalized });
                if (newIndex >= 0 && newIndex !== qs.currentIndex) {
                    await invoke('update_queue_state_index', { profilId: currentProfilId, currentIndex: newIndex });
                }
                await invoke('update_queue_state_shuffled', { profilId: currentProfilId, isShuffled: false });
            } catch (err) {
                console.error("❌ Erreur SQLite order normal :", err);
            }
            return;
        }

        // Snapshot baseline normal order before leaving "normal"
        if (currentMode === "normal" || !originalTracks) {
            originalTracks = qs.tracks.map((t, i) => ({ ...t, position: i }));
        }

        if (mode === "shuffle") {
            const shuffledUpcoming = shuffleArray(upcoming);
            const finalized = [...prefix, ...shuffledUpcoming].map((t, i) => ({ ...t, position: i }));

            orderModeWritable.set("shuffle");
            queueStateWritable.update((s) => ({
                ...s,
                tracks: finalized,
                isShuffled: true,
            }));

            try {
                await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: finalized });
                await invoke('update_queue_state_shuffled', { profilId: currentProfilId, isShuffled: true });
            } catch (err) {
                console.error("❌ Erreur SQLite shuffle ON :", err);
            }
            return;
        }

        // mode === "most_played": sort Up Next descending by play_count,
        // keeping unplayed (0) tracks in their original relative order at the bottom.
        const orderIndex = new Map<string, number>();
        originalTracks.forEach((t, idx) => orderIndex.set(t.queueId, idx));
        const countOf = (t: QueueTrack) => playCounts?.get(buildDedupeKey(t)) ?? 0;

        const sortedUpcoming = [...upcoming].sort((a, b) => {
            const ca = countOf(a);
            const cb = countOf(b);
            if (ca > 0 && cb > 0) {
                if (cb !== ca) return cb - ca;
                return (orderIndex.get(a.queueId) ?? 0) - (orderIndex.get(b.queueId) ?? 0);
            }
            if (ca > 0) return -1;
            if (cb > 0) return 1;
            return (orderIndex.get(a.queueId) ?? 0) - (orderIndex.get(b.queueId) ?? 0);
        });

        const finalized = [...prefix, ...sortedUpcoming].map((t, i) => ({ ...t, position: i }));

        orderModeWritable.set("most_played");
        queueStateWritable.update((s) => ({
            ...s,
            tracks: finalized,
            isShuffled: false,
        }));

        try {
            await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: finalized });
            await invoke('update_queue_state_shuffled', { profilId: currentProfilId, isShuffled: false });
        } catch (err) {
            console.error("❌ Erreur SQLite most_played :", err);
        }
    },
    cycleOrderMode: async (playCounts?: Map<string, number>) => {
        const current = get(orderModeWritable);
        const next: OrderMode =
            current === "normal" ? "shuffle" : current === "shuffle" ? "most_played" : "normal";
        await queueState.setOrderMode(next, playCounts);
        return next;
    },
    setIsShuffled: async (isShuffled: boolean) => {
        await queueState.setOrderMode(isShuffled ? "shuffle" : "normal");
    },
    setRepeatMode: async (repeatMode: QueueState["repeatMode"]) => {
        queueStateWritable.update((qs) => ({ ...qs, repeatMode }))

        try {
            await invoke('update_queue_state_repeat_mode', { profilId: currentProfilId, repeatMode });
        } catch (err) {
            console.error("❌ Erreur SQLite lors de la mise à jour du repeat mode :", err);
        }
    },
    getTrackById: (queueId: string): QueueTrack | undefined => {
        return get(queueStateWritable).tracks.find(track => track.queueId === queueId);
    },
    loadTrack: async (path: string) => {

        const audioFile = await invoke('open_file', { path: path }) as AudioFile;

        const newTrack: QueueTrack = {
            path,
            queueId: crypto.randomUUID(),
            profilId: currentProfilId,
            position: 0,
            title: audioFile.tags.title as string,
            artist: audioFile.tags.artist as string,
            duration: audioFile.duration as number,
            // `?.[0]?.` et non `?.[0].` : le premier point d'interrogation ne
            // protège que l'absence du tableau. Sur une liste **vide** — un
            // morceau sans pochette intégrée, cas courant quand l'illustration
            // est un `folder.jpg` à côté — `[0]` rend `undefined`, et lire
            // `.image_src` dessus lève une exception.
            //
            // Elle remontait jusqu'au `catch` de `handlePlayTrack`, qui
            // l'écrivait dans la console et n'en faisait rien : cliquer sur un
            // tel morceau ne lançait donc **rien du tout**, sans le moindre
            // message. Lancer un album entier passait, lui, par un autre
            // chemin — d'où l'impression que seuls les albums étaient jouables.
            cover: audioFile.tags.attached_images?.[0]?.image_src ?? undefined,
        };

        // 1. On met à jour l'état (le UI va s'actualiser direct)
        queueStateWritable.set({
            ...get(queueStateWritable),
            tracks: [newTrack],
            currentIndex: 0, 
        });

        // 2. Sauvegarde SQLite en fond
        try {
            await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: [newTrack] });
            await invoke('update_queue_state_index', { profilId: currentProfilId, currentIndex: 0 });
        } catch (err) {
            console.error("❌ Erreur SQLite lors du chargement :", err);
        }

        player.update({ pathFile: newTrack.path, audioFile: audioFile, trackId: newTrack.queueId });

        return newTrack;
    },
    /**
     * Charge une liste entière en se plaçant sur `path`. Sans elle, cliquer un
     * morceau réduisait la file à ce seul morceau : la lecture s'arrêtait à sa
     * fin, et « en boucle » ne faisait que le rejouer.
     */
    loadContext: async (tracks: QueueTrack[], path: string): Promise<QueueTrack | undefined> => {

        if (tracks.length === 0) return undefined;

        const qs = get(queueStateWritable);

        // Mémorisé avant tout mélange : c'est l'ordre rendu en quittant l'aléatoire.
        if (qs.isShuffled) originalTracks = tracks.map((t, i) => ({ ...t, position: i }));

        const { liste, index: currentIndex } = orderForPlayback(tracks, path, qs.isShuffled);

        queueStateWritable.set({ ...qs, tracks: liste, currentIndex });
        enregistrerFile(liste, currentIndex);

        const track = liste[currentIndex];
        // Pas d'`open_file` ici : `playFile` et `preloadTrack` le font déjà.
        player.update({ pathFile: track.path, trackId: track.queueId });

        return track;
    },
    loadTracks: async (tracks: QueueTrack[]) => {

        if (tracks.length == 0) return;

        // 1. Mettre à jour l'état — le subscribe de initQueueSync va détecter
        //    le changement de track et lancer la lecture automatiquement
        queueStateWritable.set({
            ...get(queueStateWritable),
            tracks: tracks,
            currentIndex: 0,
        });

        // 2. Sauvegarde SQLite en fond
        try {
            await invoke('replace_queue_tracks', { profilId: currentProfilId, payload: tracks });
            await invoke('update_queue_state_index', { profilId: currentProfilId, currentIndex: 0 });
        } catch (err) {
            console.error("❌ Erreur SQLite lors du chargement :", err);
        }

        return tracks[0].queueId;
    },
};