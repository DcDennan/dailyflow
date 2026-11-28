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
  const shouldClose = distance > 100 || (distance > 8 && velocity > 0.8);
  if (!shouldClose) {
    handlers.animateBack();
  } else if (hasUnsavedChanges) {
    handlers.animateBack(handlers.confirm);
  } else {
    handlers.animateOut(handlers.close);
  }
}
