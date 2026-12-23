/**
 * The camera of the 3D fish, read by the sea behind the dashboard (SeaBackdrop): turning the fish turns the surface, the reef and the sand too.
 * unit = px per model unit at the fish (0 = no 3D fish on this page, the sea then looks from the side).
 */
export const seaCam: { x: number[]; y: number[]; z: number[]; unit: number } = { x: [.958, 0, .287], y: [-.05, .984, .17], z: [-.282, -.177, .943], unit: 0 };
