"use client"

import { createClient } from "@/lib/supabase/client"

/** The private bucket for expense receipts (see the expense_attachments migration). */
export const EXPENSE_BUCKET = "expense-attachments"

/** What the browser accepts and sends: the same numbers as the bucket and the database. */
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"]
export const MAX_FILE_BYTES = 5 * 1024 * 1024
/** A photo is shrunk until its longest side is this many pixels. A receipt stays readable. */
const MAX_SIDE = 1600
const JPEG_QUALITY = 0.8

export type PreparedFile = { file: File; originalBytes: number }

function readableSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/**
 * Gets a chosen file ready to upload. Photos are shrunk in the browser (longest side 1600 px, JPEG quality 0.8) so they upload
 * fast on mobile data and use little storage; a phone photo of 3 to 5 MB becomes a few hundred KB. A PDF is sent as it is.
 * Throws an Error with a sentence a person can read when the file cannot be used.
 */
export async function prepareFile(file: File): Promise<PreparedFile> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error(`${file.name} is not a photo or a PDF. Choose a JPEG, PNG or WebP photo, or a PDF.`)
  }
  if (file.type === "application/pdf") {
    if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is ${readableSize(file.size)}. A PDF can be at most 5 MB.`)
    return { file, originalBytes: file.size }
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(`${file.name} could not be read as a photo. Try taking the photo again.`)
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser cannot prepare photos. Try another browser.")
  // A transparent PNG would turn black as a JPEG: paint white first.
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, width, height)
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY))
  if (!blob) throw new Error(`${file.name} could not be prepared. Try again.`)

  // Keep the original when shrinking would make a small JPEG bigger.
  if (file.type === "image/jpeg" && blob.size >= file.size && file.size <= MAX_FILE_BYTES) return { file, originalBytes: file.size }
  if (blob.size > MAX_FILE_BYTES) throw new Error(`${file.name} is still too large after shrinking. Take a closer photo.`)

  const name = file.name.replace(/\.[^.]+$/, "") || "photo"
  return { file: new File([blob], `${name}.jpg`, { type: "image/jpeg" }), originalBytes: file.size }
}

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }

export type UploadedFile = { path: string; fileName: string; contentType: string; sizeBytes: number }

/**
 * Sends one prepared file to the expense's folder in the private bucket, as the signed-in user (the storage rules decide
 * whether that is allowed). Returns what the server needs to record it. The path is "<expense id>/<random>.<ext>".
 */
export async function uploadExpenseFile(expenseId: string, file: File): Promise<UploadedFile> {
  const extension = EXTENSIONS[file.type]
  if (!extension) throw new Error(`${file.name} is not a photo or a PDF.`)
  const path = `${expenseId}/${crypto.randomUUID()}.${extension}`
  const supabase = createClient()
  const { error } = await supabase.storage.from(EXPENSE_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw new Error(`${file.name} could not be uploaded. Check your connection and try again.`)
  return { path, fileName: file.name, contentType: file.type, sizeBytes: file.size }
}
