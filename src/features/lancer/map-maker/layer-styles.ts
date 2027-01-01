// How the map's layers look, shared by the page and exported images

// A zone's sizes at 100% zoom, in map pixels. Lines and glows are clipped to the zone, so only the
// inner half of each shows
export const ZONE_LINE = 5.5
export const ZONE_GLOW = 12
export const ZONE_EDGE = 1.4
export const ZONE_DASH = 7

/** Between two touching objects, in map pixels at 100% zoom */
export const TOUCHING_LINE = 3
export const TOUCHING_LINE_OPACITY = 0.7

export const ZONE_GLOW_OPACITY = 0.3
export const ZONE_EDGE_OPACITY = 0.8

/** The dark outline around zone labels and object names, as a share of their font size */
export const TEXT_OUTLINE = 0.25
