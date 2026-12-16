/** Deliver only the bytes that the server verified against the sealed digest. */
export function downloadVerifiedFile(result: {
  verified: boolean;
  filename: string;
  mimeType: string;
  size: number;
  base64Content: string;
}): void {
  if (!result.verified || typeof result.base64Content !== "string") {
    throw new Error("No verified file was returned by the server.");
  }
  const binary = atob(result.base64Content);
  if (binary.length !== result.size) {
    throw new Error("The downloaded file is incomplete. Please retry.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: result.mimeType || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.filename || "document";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // Allow browsers enough time to consume the Blob before revoking it.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
