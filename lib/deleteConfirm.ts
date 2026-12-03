// Node ids the user already confirmed deleting (from a node's trash button or the
// right-click menu), so the canvas-wide Backspace check doesn't ask a second time
export const preConfirmed = new Set<string>();
