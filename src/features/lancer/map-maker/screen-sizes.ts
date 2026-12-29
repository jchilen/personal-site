// The narrowest window where the toolbar fits on one row, with room for a useful map between the
// two side panels. Below this, the phone layout takes over
export const DESKTOP_QUERY = '(min-width: 1200px)'

// Desktop windows too narrow for the Help button's name when the toolbar is at its widest: Erase on,
// and the longest map size. The tight-desktop variant in index.css has the same widths, and closes up
// the toolbar's spacing to make room for the button's icon
export const TIGHT_DESKTOP_QUERY =
    '(min-width: 1200px) and (max-width: 1299.98px)'

// A phone held sideways. The phone layout then gives the map the height of its rows of buttons
export const SIDEWAYS_QUERY = '(orientation: landscape) and (max-height: 499px)'
