// The narrowest window where the toolbar fits on one row, with room for a useful map between the
// two side panels. Below this, the phone layout takes over
export const DESKTOP_QUERY = '(min-width: 1200px)'

// A phone held sideways. The phone layout then gives the map the height of its rows of buttons
export const SIDEWAYS_QUERY = '(orientation: landscape) and (max-height: 499px)'
