type SheetDismissHandlers = {
  animateBack: (after?: () => void) => void;
  animateOut: (after: () => void) => void;
  close: () => void;
  confirm: () => void;
};

export function settleSheetDismiss(
  distance: number,
  velocity: number,
  hasUnsavedChanges: boolean,
  handlers: SheetDismissHandlers,
) {
  const shouldClose = distance > 96 || (distance > 18 && velocity > 0.55);
  if (!shouldClose) {
    handlers.animateBack();
  } else if (hasUnsavedChanges) {
    handlers.animateBack(handlers.confirm);
  } else {
    handlers.animateOut(handlers.close);
  }
}
