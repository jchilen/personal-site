import artSizes from './art-sizes.json'

export type Artist = {
    name: string
    // Where to see more of their work. Their name links to it, or shows as plain text without one
    url?: string
    // What they made, which starts their credit line: "Logo" gives "Logo by {name}"
    role: string
}

export type Art = {
    // The name the image script gives the web versions, made from the original's file name in
    // art-originals: FF_Arminius_Art.png becomes arminius
    slug: string
    title: string
    // What the piece shows, for people who can't see it
    alt: string
    artist: Artist
}

const ARTISTS = {
    frames: {
        name: 'MagnusArt',
        url: 'https://magnus-art.carrd.co/',
        role: 'Frame art',
    },
    logo: {
        name: 'Gregory Takenaga',
        role: 'Logo',
    },
} satisfies Record<string, Artist>

// The banner credits each of these on its own line, in this order
export const PROJECT_CREDITS: Artist[] = [ARTISTS.logo, ARTISTS.frames]

// The first piece gets the banner at the top of the page, and the rest fill the grid below it.
// To add a piece, put its original in art-originals, run npm run gallery:images, then add it here.
// The grid shows them in this order
export const GALLERY: Art[] = [
    {
        slug: 'logo-teal',
        title: 'Frontiers of the Infinite',
        alt: 'The Frontier Foundry logo, a stylized hammer with a star in it.',
        artist: ARTISTS.logo,
    },
    {
        slug: 'takamori',
        title: 'Takamori',
        alt: 'Takamori frame art, a Samurai-inspired mech.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'zizka',
        title: 'Zizka',
        alt: 'Zizka frame art, a mechanized venomous snake.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'arminius',
        title: 'Arminius',
        alt: 'Arminius frame art, a large mech bending the terrain and weather to its will.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'ataturk',
        title: 'Ataturk',
        alt: 'Ataturk frame art, holding a missile launcher while little drones run around it.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'geronimo',
        title: 'Geronimo',
        alt: 'Geronimo frame art, a hacker frame with various antennae.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'lafayette',
        title: 'Lafayette',
        alt: 'Lafayette frame art, a battlefield commander with a 3d digital map projecting from its hand.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'pancho',
        title: 'Pancho',
        alt: 'Pancho frame art, a crouching mech aims a sniper rifle while cloaked in a cosmic hood.',
        artist: ARTISTS.frames,
    },
    {
        slug: 'spartacus',
        title: 'Spartacus',
        alt: 'Spartacus frame art, a mech with a projected shield around it holding back an explosive impact.',
        artist: ARTISTS.frames,
    },
]

// Each piece's width and height, written by the image script. Typed as possibly missing, since a
// piece can be added here before the script has run on it
const SIZES: Record<string, { width: number; height: number } | undefined> =
    artSizes

// The browser reserves the image's space from these before it loads, so nothing jumps around
export function artSize(art: Art): { width: number; height: number } {
    return SIZES[art.slug] ?? { width: 1, height: 1 }
}

export const smallSrc = (art: Art): string => `/gallery/${art.slug}-small.webp`
export const largeSrc = (art: Art): string => `/gallery/${art.slug}-large.webp`
