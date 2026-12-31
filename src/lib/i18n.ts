'use client';

import { useSyncExternalStore } from 'react';

// 'in 2 days', 'in 5 hours', 'in under an hour'
const inTime = (hours: number) =>
    hours >= 24 ? `in ${Math.floor(hours / 24)} day${hours >= 48 ? 's' : ''}`
        : hours >= 1 ? `in ${Math.floor(hours)} hour${hours >= 2 ? 's' : ''}` : 'in under an hour';
const dans = (hours: number) =>
    hours >= 24 ? `dans ${Math.floor(hours / 24)} jour${hours >= 48 ? 's' : ''}`
        : hours >= 1 ? `dans ${Math.floor(hours)} heure${hours >= 2 ? 's' : ''}` : "dans moins d'une heure";
const s = (n: number) => n > 1 ? 's' : ''; // plural ending, both languages

const en = {
    // Common
    backHome: 'Back to the start',
    loading: 'Loading...',
    me: 'Me',
    from: (name: string) => `From ${name}`,
    fromYourself: 'From yourself',
    yourself: 'Yourself',
    unknownError: 'unknown error',
    linkCopied: 'Link copied',
    copyByHand: 'Copy this link:',
    returnToSender: 'Return to sender',
    back: 'Back',
    close: 'Close',
    backToBoard: 'Back to the board',

    // Prints
    print: 'Print',
    printSheep: 'Sheep',
    printSunrise: 'Sunrise',
    printPlum: 'Plum blossom',

    // Landing
    headline1: 'Write now.',
    headline2: 'Read at midnight.',
    subtitle: 'New Year cards for the people you love. Everyone writes to everyone, and all the cards arrive at midnight.',
    yourName: 'Your name',
    groupName: 'Group name',
    start: 'Start a group',
    creating: 'Creating...',
    noAccount: 'No account. Encrypted on your phone.',
    yourGroups: 'Your groups on this device',
    openBackup: 'Open a backup',
    createFailed: (reason: string) => `The group could not be created: ${reason}. Please try again.`,

    // Join
    groupNotFoundTitle: 'This group does not exist',
    groupNotFound: 'It may have been deleted, or the link is wrong. Ask your friend to send you the link again.',
    inviteIncompleteTitle: 'This link is incomplete',
    inviteIncomplete: 'The end of the invite link got lost on the way. Ask your friend to copy it again and send you the whole link.',
    joinTitle: (name: string) => `Join ${name}`,
    joinSubtitle: 'Write a New Year card to each person here. Theirs reach you on 1 January, at your midnight.',
    joinNameHint: 'Use the name your friends know. They will see it on your cards.',
    joining: 'Joining...',
    joinGroup: 'Join the group',
    alreadyJoined: 'Already joined on this device? Open your cards',
    joinFailed: (reason: string) => `Could not join the group: ${reason}. Check that your invite link is complete.`,

    // Board
    entering: 'Sorting your mail...',
    invalidLinkTitle: 'This private link does not work',
    invalidLink: 'It may be cut short, or the group no longer exists. Check that you have the whole link.',
    connectionErrorTitle: 'The connection failed',
    connectionError: 'Your cards are safe. Check your internet connection, then try again.',
    tryAgain: 'Try again',
    deliveredIn: (hours: number) => `Delivered ${inTime(hours)}, at your midnight`,
    cardsLeft: (n: number) => n === 0 ? 'All your cards are posted' : `${n} card${s(n)} left to write`,
    startWithSelf: 'Start with a card to yourself',
    selfUnlocks: 'Your own card is what lets you collect your mail on 1 January.',
    friendsAppear: "Your friends' cards appear here when they join",
    write: 'Write',
    edit: 'Edit',
    writeTo: (name: string) => `Write the card for ${name}`,
    editTo: (name: string) => `Edit the card for ${name}`,
    readFrom: (name: string) => `Read the card from ${name}`,
    postOfficeHolds: (n: number) => n === 0 ? 'No card for you yet.' : `The post office holds ${n} card${s(n)} for you.`,
    friendsInGroup: (n: number) => `${n} friend${s(n)} in the group`,
    invite: 'Invite',
    saveLinkTitle: 'Save your private link',
    saveLinkText: 'It is the only way back to your cards on another device. If you lose it, nobody can restore it.',
    copyPrivateLink: 'Copy my private link',
    myPrivateLink: 'My private link',
    sendToMyself: 'Send it to myself',
    privateShareTitle: (name: string) => `My private link to ${name}, only for me`,
    favoriteIphone: 'Or add this page to your favorites: tap the Share button, then "Add to Favorites".',
    favoriteAndroid: 'Or add this page to your favorites: open the browser menu, then tap the star.',
    favoriteMac: 'Or add this page to your favorites: press ⌘ D.',
    favoritePc: 'Or add this page to your favorites: press Ctrl + D.',
    favoriteInApp: 'To add this page to your favorites, first open it in your usual browser, from the menu of this app.',
    savedIt: 'I saved it',
    inviteTitle: 'Invite your friends',
    inviteText: 'Send one link to everyone. Anyone who has it can join, so keep it inside the group.',
    shareInvite: 'Share the invite link',
    shareTitle: (name: string) => `Join ${name} on Quiet Wish`,
    wishUnreadable: "This wish couldn't be decrypted on this device.",

    // Board after midnight
    happyNewYear: 'Happy New Year',
    wroteToYou: (n: number, total: number) => `${n} of ${total} friend${s(total)} wrote to you.`,
    readMyCards: 'Read my cards',
    stillTime: 'There is still time to write',
    keepMyCards: 'Keep my cards',
    mailWaiting: 'Your mail is waiting',
    bundle: (n: number) => `${n} card${s(n)}`,
    firstToYourself: 'First, a card to yourself',
    firstToYourselfText: (year: number | undefined) => `Tell yourself what you hope for${year ? ` in ${year}` : ''}. Once it is posted, you can read your mail.`,
    writeToMyself: 'Write to myself',
    seeGroup: 'See the group',

    // Write
    cardOf: (i: number, n: number) => `Card ${i} of ${n}`,
    previousCard: 'Previous card',
    nextCard: 'Next card',
    wishFor: (name: string) => `Your wish for ${name}`,
    wishPlaceholder: (name: string) => `Dear ${name}, I wish you...`,
    selfPlaceholder: 'This year, I hope...',
    post: 'Stamp and post',
    posting: 'Posting...',
    saveFailed: 'Your card was not posted. Check your connection and try again: your text is still here.',

    // Read
    preparing: 'Untying your cards...',
    mailHere: 'The mail is here',
    pullToRead: 'Pull the sleeve down to read. Swipe for the next.',
    fromLabel: 'From',
    toFromLabel: (to: string) => `To ${to}, from`,
    position: (i: number, n: number) => `${i} of ${n}`,
    earlierStamps: 'Earlier cards',
    laterStamps: 'Later cards',

    // Keep
    keepTitle: 'Keep your cards',
    keepText: 'They hold only what you wrote and what was written to you.',
    yearbook: 'Yearbook',
    yearbookHint: 'A PDF book of the night: the cards you received, and the ones you sent back.',
    downloadYearbook: 'Download the yearbook',
    makingYearbook: 'Making your yearbook...',
    yearbookLocked: 'A PDF of your cards, ready after midnight',
    backupFile: 'Backup file',
    backupHint: 'To read your cards again later, with "Open a backup" on the start page',
    download: 'Download',
    pdfFailed: 'The PDF could not be made. Please try again.',
    nightPicture: 'Picture of the night',
    nightHint: 'Your photo goes only into your PDF. It never leaves this device.',
    nightLine: 'Where were you at midnight?',
    nightExample: 'Midnight in Lyon, breakfast in Osaka',
    bookShape: 'Shape of the yearbook',
    shapeTall: 'For a phone',
    shapeWide: 'For a computer',
    addPhoto: 'Add your photo',
    changePhoto: 'Change your photo',
    yourPhoto: 'Your photo',
    pictureWindows: 'Windows at different hours',
    pictureFireworks: 'Fireworks',
    pictureShrine: 'Shrine gate',
    pictureToast: 'A toast',
    photoFailed: 'This photo could not be opened. Please try another one.',

    // Backup replay
    uploadHint: 'Choose the .json file you downloaded from your group. It stays on this device.',
    chooseFile: 'Choose the file',
    invalidJson: 'This file is not a Quiet Wish backup.',
    exportedOn: (date: string, n: number) => `Saved on ${date}, ${n} card${s(n)}`,
    whoseCards: 'Cards written to',
    everyone: 'Everyone',
    readOneByOne: 'Read them one by one',
    noCards: 'No cards here.',
    toFrom: (to: string, from: string) => `To ${to}, from ${from}`,
    printPage: 'Print this page',

    // PDF
    pdfFor: (name: string) => `New Year cards for ${name}`,
    pdfWrote: (n: number, year: number | string) => `For New Year ${year}, ${n === 1 ? 'one person' : `${n} people`} wrote to you.`,
    pdfCardFrom: 'A card from',
    pdfCardFromYourself: 'A card from yourself',
    pdfYouWrote: (to: string) => `You wrote to ${to}`,
    pdfToYourself: (name: string) => `${name}, to yourself`,
    pdfHappy: (year: number | string) => `Happy New Year ${year}`,
    pdfMadeWith: 'Made with Quiet Wish',
};

export type Dict = typeof en;

const fr: Dict = {
    backHome: 'Revenir au début',
    loading: 'Chargement...',
    me: 'Moi',
    from: (name) => `De ${name}`,
    fromYourself: 'De vous-même',
    yourself: 'Vous-même',
    unknownError: 'erreur inconnue',
    linkCopied: 'Lien copié',
    copyByHand: 'Copiez ce lien :',
    returnToSender: "Retour à l'expéditeur",
    back: 'Retour',
    close: 'Fermer',
    backToBoard: 'Retour au groupe',

    print: 'Motif',
    printSheep: 'Mouton',
    printSunrise: 'Lever de soleil',
    printPlum: 'Fleurs de prunier',

    headline1: 'Écrivez maintenant.',
    headline2: 'Lisez à minuit.',
    subtitle: 'Des cartes de vœux entre proches. Chacun écrit à chacun, et toutes les cartes arrivent à minuit.',
    yourName: 'Votre nom',
    groupName: 'Nom du groupe',
    start: 'Créer un groupe',
    creating: 'Création...',
    noAccount: 'Sans compte. Chiffré sur votre téléphone.',
    yourGroups: 'Vos groupes sur cet appareil',
    openBackup: 'Ouvrir une sauvegarde',
    createFailed: (reason) => `Le groupe n'a pas pu être créé : ${reason}. Veuillez réessayer.`,

    groupNotFoundTitle: "Ce groupe n'existe pas",
    groupNotFound: 'Il a peut-être été supprimé, ou le lien est erroné. Demandez à votre proche de vous renvoyer le lien.',
    inviteIncompleteTitle: 'Ce lien est incomplet',
    inviteIncomplete: "La fin du lien d'invitation s'est perdue en route. Demandez à votre proche de le copier de nouveau et de vous l'envoyer en entier.",
    joinTitle: (name) => `Rejoindre ${name}`,
    joinSubtitle: 'Écrivez une carte de vœux à chaque personne du groupe. Les leurs vous arrivent le 1er janvier, à votre minuit.',
    joinNameHint: 'Prenez le nom que vos proches connaissent. Ils le verront sur vos cartes.',
    joining: 'Un instant...',
    joinGroup: 'Rejoindre le groupe',
    alreadyJoined: 'Déjà membre sur cet appareil ? Ouvrez vos cartes',
    joinFailed: (reason) => `Impossible de rejoindre le groupe : ${reason}. Vérifiez que votre lien d'invitation est complet.`,

    entering: 'Tri de votre courrier...',
    invalidLinkTitle: 'Ce lien privé ne fonctionne pas',
    invalidLink: "Il est peut-être coupé, ou le groupe n'existe plus. Vérifiez que vous avez le lien entier.",
    connectionErrorTitle: 'La connexion a échoué',
    connectionError: 'Vos cartes sont en sécurité. Vérifiez votre connexion internet, puis réessayez.',
    tryAgain: 'Réessayer',
    deliveredIn: (hours) => `Livraison ${dans(hours)}, à votre minuit`,
    cardsLeft: (n) => n === 0 ? 'Toutes vos cartes sont postées' : `Encore ${n} carte${s(n)} à écrire`,
    startWithSelf: 'Commencez par une carte pour vous',
    selfUnlocks: "C'est votre propre carte qui vous permet de retirer votre courrier le 1er janvier.",
    friendsAppear: "Les cartes de vos proches apparaîtront ici à leur arrivée",
    write: 'Écrire',
    edit: 'Modifier',
    writeTo: (name) => `Écrire la carte pour ${name}`,
    editTo: (name) => `Modifier la carte pour ${name}`,
    readFrom: (name) => `Lire la carte de ${name}`,
    postOfficeHolds: (n) => n === 0 ? 'Pas encore de carte pour vous.' : `La poste garde ${n} carte${s(n)} pour vous.`,
    friendsInGroup: (n) => `${n} proche${s(n)} dans le groupe`,
    invite: 'Inviter',
    saveLinkTitle: 'Gardez votre lien privé',
    saveLinkText: "C'est le seul moyen de retrouver vos cartes sur un autre appareil. Si vous le perdez, personne ne peut le récupérer.",
    copyPrivateLink: 'Copier mon lien privé',
    myPrivateLink: 'Mon lien privé',
    sendToMyself: "Me l'envoyer",
    privateShareTitle: (name) => `Mon lien privé vers ${name}, pour moi seulement`,
    favoriteIphone: 'Ou ajoutez cette page à vos favoris : touchez le bouton Partager, puis «\u00a0Ajouter aux favoris\u00a0».',
    favoriteAndroid: "Ou ajoutez cette page à vos favoris : ouvrez le menu du navigateur, puis touchez l'étoile.",
    favoriteMac: 'Ou ajoutez cette page à vos favoris : appuyez sur ⌘ D.',
    favoritePc: 'Ou ajoutez cette page à vos favoris : appuyez sur Ctrl + D.',
    favoriteInApp: "Pour ajouter cette page à vos favoris, ouvrez-la d'abord dans votre navigateur habituel, depuis le menu de cette application.",
    savedIt: "Je l'ai gardé",
    inviteTitle: 'Invitez vos proches',
    inviteText: 'Envoyez un seul lien à tout le monde. Toute personne qui le reçoit peut entrer : gardez-le dans le groupe.',
    shareInvite: "Partager le lien d'invitation",
    shareTitle: (name) => `Rejoignez ${name} sur Quiet Wish`,
    wishUnreadable: "Ce vœu n'a pas pu être déchiffré sur cet appareil.",

    happyNewYear: 'Bonne année',
    wroteToYou: (n, total) => `${n} proche${s(n)} sur ${total} vous ${n > 1 ? 'ont' : 'a'} écrit.`,
    readMyCards: 'Lire mes cartes',
    stillTime: "Il est encore temps d'écrire",
    keepMyCards: 'Garder mes cartes',
    mailWaiting: 'Votre courrier vous attend',
    bundle: (n) => `${n} carte${s(n)}`,
    firstToYourself: "D'abord, une carte pour vous",
    firstToYourselfText: (year) => `Dites-vous ce que vous espérez${year ? ` pour ${year}` : ''}. Une fois la carte postée, vous pourrez lire votre courrier.`,
    writeToMyself: "M'écrire une carte",
    seeGroup: 'Voir le groupe',

    cardOf: (i, n) => `Carte ${i} sur ${n}`,
    previousCard: 'Carte précédente',
    nextCard: 'Carte suivante',
    wishFor: (name) => `Votre vœu pour ${name}`,
    wishPlaceholder: (name) => `Cher·e ${name}, je te souhaite...`,
    selfPlaceholder: "Cette année, j'espère...",
    post: 'Timbrer et poster',
    posting: 'Envoi...',
    saveFailed: "Votre carte n'est pas partie. Vérifiez votre connexion et réessayez : votre texte est toujours là.",

    preparing: 'On détache vos cartes...',
    mailHere: 'Le courrier est arrivé',
    pullToRead: 'Baissez le fourreau pour lire. Balayez pour la carte suivante.',
    fromLabel: 'De',
    toFromLabel: (to) => `Pour ${to}, de`,
    position: (i, n) => `${i} sur ${n}`,
    earlierStamps: 'Cartes précédentes',
    laterStamps: 'Cartes suivantes',

    keepTitle: 'Gardez vos cartes',
    keepText: 'Ces fichiers ne contiennent que ce que vous avez écrit et ce que vous avez reçu.',
    yearbook: 'Album',
    yearbookHint: 'Un livre en PDF de cette nuit\u00a0: les cartes reçues, et celles que vous avez envoyées en retour.',
    downloadYearbook: "Télécharger l'album",
    makingYearbook: "Création de l'album...",
    yearbookLocked: 'Un PDF de vos cartes, disponible après minuit',
    backupFile: 'Sauvegarde',
    backupHint: 'Pour relire vos cartes plus tard, avec «\u00a0Ouvrir une sauvegarde\u00a0» sur la page de départ',
    download: 'Télécharger',
    pdfFailed: "Le PDF n'a pas pu être créé. Veuillez réessayer.",
    nightPicture: 'Image de la soirée',
    nightHint: 'Votre photo va seulement dans votre PDF. Elle ne quitte jamais cet appareil.',
    nightLine: 'Où étiez-vous à minuit\u00a0?',
    nightExample: 'Minuit à Lyon, petit-déjeuner à Osaka',
    bookShape: "Format de l'album",
    shapeTall: 'Pour téléphone',
    shapeWide: 'Pour ordinateur',
    addPhoto: 'Ajouter votre photo',
    changePhoto: 'Changer votre photo',
    yourPhoto: 'Votre photo',
    pictureWindows: 'Des fenêtres à des heures différentes',
    pictureFireworks: "Feux d'artifice",
    pictureShrine: 'Portique de sanctuaire',
    pictureToast: 'On trinque',
    photoFailed: "Cette photo n'a pas pu être ouverte. Essayez-en une autre.",

    uploadHint: 'Choisissez le fichier .json téléchargé depuis votre groupe. Il reste sur cet appareil.',
    chooseFile: 'Choisir le fichier',
    invalidJson: "Ce fichier n'est pas une sauvegarde Quiet Wish.",
    exportedOn: (date, n) => `Enregistrée le ${date}, ${n} carte${s(n)}`,
    whoseCards: 'Cartes écrites à',
    everyone: 'Tout le monde',
    readOneByOne: 'Les lire une par une',
    noCards: 'Aucune carte ici.',
    toFrom: (to, from) => `Pour ${to}, de ${from}`,
    printPage: 'Imprimer cette page',

    pdfFor: (name) => `Cartes de vœux pour ${name}`,
    pdfWrote: (n, year) => `Pour le Nouvel An ${year}, ${n === 1 ? 'une personne vous a écrit' : `${n} personnes vous ont écrit`}.`,
    pdfCardFrom: 'Une carte de',
    pdfCardFromYourself: 'Une carte de vous-même',
    pdfYouWrote: (to) => `Vous avez écrit à ${to}`,
    pdfToYourself: (name) => `${name}, à vous-même`,
    pdfHappy: (year) => `Bonne année ${year}`,
    pdfMadeWith: 'Fait avec Quiet Wish',
};

export type Lang = 'en' | 'fr';
export const dict: Record<Lang, Dict> = { en, fr };

// Saved choice, else the browser language. Shared by every component through one store.
const KEY = 'qw_lang';
const listeners = new Set<() => void>();
let chosen: Lang | null = null; // in-memory, for when storage is blocked

function readLang(): Lang {
    if (chosen) return chosen;
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === 'en' || saved === 'fr') return saved;
    } catch { /* storage blocked: fall through */ }
    return navigator.language.startsWith('fr') ? 'fr' : 'en';
}

export function setLang(lang: Lang) {
    chosen = lang;
    try { localStorage.setItem(KEY, lang); } catch { /* switches, but not remembered */ }
    listeners.forEach(l => l());
}

// For non-React code (the data layer). Components use useT so they re-render on a switch.
export function currentT(): Dict {
    return dict[typeof window === 'undefined' ? 'en' : readLang()];
}

export function useT() {
    const lang = useSyncExternalStore(
        cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
        readLang,
        () => 'en' as Lang
    );
    return { lang, t: dict[lang] };
}
