import Swal from "sweetalert2";

export const CONFIRM_COLOUR = "#2f6b3a";
const DANGER_COLOUR = "#d33";

/** A confirmation popup. Resolves true when the person confirms. */
export async function confirmDialog(options: {
  title: string;
  text?: string;
  confirmText: string;
  danger?: boolean;
}): Promise<boolean> {
  const result = await Swal.fire({
    title: options.title,
    text: options.text,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: options.confirmText,
    cancelButtonText: "Cancel",
    confirmButtonColor: options.danger ? DANGER_COLOUR : CONFIRM_COLOUR,
    cancelButtonColor: "#6c757d",
    reverseButtons: false,
  });
  return result.isConfirmed;
}

export function toast(kind: "success" | "error", message: string): void {
  void Swal.fire({
    toast: true,
    position: "top-end",
    icon: kind,
    title: message,
    showConfirmButton: false,
    timer: 1000,
    timerProgressBar: true,
  });
}
